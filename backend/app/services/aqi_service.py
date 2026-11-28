"""Service for fetching real-time and forecast air quality data.

Current AQI reading: WAQI (aqicn.org) government ground stations (primary)
                      -> Open-Meteo atmospheric model (fallback).
Hourly & 3-day forecast: Open-Meteo Air Quality API (always).
Geocoding / reverse-geocoding: Open-Meteo + OSM Nominatim + BigDataCloud (with TTL cache).
"""

import datetime
import logging
import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

import httpx
from fastapi import HTTPException, status

from app.core.cache import aqi_cache, geocode_cache
from app.core.config import settings
from app.models.aqi import (
    US_AQI_META,
    AirQualitySnapshot,
    DailyAQISummary,
    HourlyAQIPoint,
    SafeTimeWindow,
    calculate_india_naqi_category,
    calculate_us_aqi_category,
)

logger = logging.getLogger("shwaas.aqi")

BreakpointTable = Sequence[Tuple[float, float, int, int]]

# US EPA AQI Breakpoints for PM2.5 (24-hr average in µg/m³)
PM25_BREAKPOINTS: BreakpointTable = [
    (0.0, 12.0, 0, 50),  # Good
    (12.1, 35.4, 51, 100),  # Moderate
    (35.5, 55.4, 101, 150),  # Unhealthy for Sensitive Groups
    (55.5, 150.4, 151, 200),  # Unhealthy
    (150.5, 250.4, 201, 300),  # Very Unhealthy
    (250.5, 500.4, 301, 500),  # Hazardous
]

# Official India CPCB NAQI Breakpoints for PM2.5 (µg/m³)
INDIA_NAQI_PM25_BREAKPOINTS: BreakpointTable = [
    (0.0, 30.0, 0, 50),  # Good
    (30.1, 60.0, 51, 100),  # Satisfactory
    (60.1, 90.0, 101, 200),  # Moderately Polluted
    (90.1, 120.0, 201, 300),  # Poor
    (120.1, 250.0, 301, 400),  # Very Poor
    (250.1, 500.0, 401, 500),  # Severe
]

# Official India CPCB NAQI Breakpoints for PM10 (µg/m³)
INDIA_NAQI_PM10_BREAKPOINTS: BreakpointTable = [
    (0.0, 50.0, 0, 50),  # Good
    (50.1, 100.0, 51, 100),  # Satisfactory
    (100.1, 250.0, 101, 200),  # Moderately Polluted
    (250.1, 350.0, 201, 300),  # Poor
    (350.1, 430.0, 301, 400),  # Very Poor
    (430.1, 600.0, 401, 500),  # Severe
]


def _linear_subindex(conc: float, table: BreakpointTable, cap_above: float) -> int:
    """Computes linear piecewise AQI sub-index from concentration and breakpoint table."""
    if conc <= 0.0:
        return 0
    c = round(conc, 1)
    for c_low, c_high, i_low, i_high in table:
        if c_low <= c <= c_high:
            return round(((i_high - i_low) / (c_high - c_low)) * (c - c_low) + i_low)
    return min(round(500 + (c - cap_above)), 999)


def pm25_to_us_aqi(pm25: float) -> int:
    """Converts PM2.5 concentration (µg/m³) to US EPA AQI index (0-500+)."""
    return _linear_subindex(pm25, PM25_BREAKPOINTS, cap_above=500.4)


def pm25_to_india_naqi(pm25: float) -> int:
    """Converts PM2.5 concentration (µg/m³) to official India CPCB NAQI sub-index."""
    return _linear_subindex(pm25, INDIA_NAQI_PM25_BREAKPOINTS, cap_above=500.0)


def pm10_to_india_naqi(pm10: float) -> int:
    """Converts PM10 concentration (µg/m³) to official India CPCB NAQI sub-index."""
    return _linear_subindex(pm10, INDIA_NAQI_PM10_BREAKPOINTS, cap_above=600.0)


def calculate_india_naqi(pm25: float, pm10: float) -> int:
    """Computes official CPCB India NAQI as max(PM2.5 sub-index, PM10 sub-index)."""
    return max(pm25_to_india_naqi(pm25), pm10_to_india_naqi(pm10))


MAX_WAQI_STATION_DISTANCE_KM = 75.0


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Computes great-circle distance in kilometers between two lat/lon pairs."""
    r_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return 2 * r_km * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class _WAQIReading:
    """Parsed current-reading from a WAQI geo-feed response."""

    __slots__ = ("aqi", "pm25", "pm10", "dominant_pollutant", "station_name", "timestamp")

    def __init__(
        self,
        aqi: int,
        pm25: float,
        pm10: float,
        dominant_pollutant: str,
        station_name: str,
        timestamp: str,
    ):
        self.aqi = aqi
        self.pm25 = pm25
        self.pm10 = pm10
        self.dominant_pollutant = dominant_pollutant
        self.station_name = station_name
        self.timestamp = timestamp


class AirQualityService:
    """Client service managing WAQI ground-station + Open-Meteo forecast AQI data."""

    def __init__(self) -> None:
        self._http_client: Optional[httpx.AsyncClient] = None

    def _get_http_client(self) -> httpx.AsyncClient:
        """Reuses a single HTTP connection pool across outbound API calls."""
        if self._http_client is None or self._http_client.is_closed:
            self._http_client = httpx.AsyncClient(
                timeout=6.0,
                limits=httpx.Limits(max_keepalive_connections=10, max_connections=25),
            )
        return self._http_client

    async def reverse_geocode(self, lat: float, lon: float) -> Tuple[str, str]:
        """Resolves coordinates into a real city/locality and country with 24h TTL caching."""
        cache_key = f"revgeo_{round(lat, 2)}_{round(lon, 2)}"
        cached = geocode_cache.get(cache_key)
        if isinstance(cached, tuple) and len(cached) == 2:
            return cached

        client = self._get_http_client()
        # 1. Try OpenStreetMap Nominatim
        try:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={
                    "format": "jsonv2",
                    "lat": lat,
                    "lon": lon,
                    "zoom": 10,
                    "accept-language": "en",
                },
                headers={"User-Agent": "Shwaas-AirAssist/1.0"},
                timeout=4.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                addr = data.get("address", {})
                city = (
                    addr.get("city")
                    or addr.get("town")
                    or addr.get("suburb")
                    or addr.get("municipality")
                    or addr.get("village")
                    or addr.get("state_district")
                    or addr.get("state")
                )
                country = addr.get("country") or ""
                if city:
                    result = (str(city), str(country or "Detected Area"))
                    geocode_cache.set(cache_key, result, 86400)
                    return result
        except Exception:
            pass

        # 2. Try BigDataCloud free reverse geocode endpoint
        try:
            resp = await client.get(
                "https://api.bigdatacloud.net/data/reverse-geocode-client",
                params={"latitude": lat, "longitude": lon, "localityLanguage": "en"},
                timeout=4.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                city = data.get("city") or data.get("locality") or data.get("principalSubdivision")
                country = data.get("countryName") or ""
                if city:
                    result = (str(city), str(country or "Detected Area"))
                    geocode_cache.set(cache_key, result, 86400)
                    return result
        except Exception:
            pass

        return f"{round(lat, 2)}, {round(lon, 2)}", "Detected Area"

    async def _fetch_waqi_current(self, lat: float, lon: float) -> Optional[_WAQIReading]:
        """Fetches the nearest government monitoring station reading from WAQI."""
        token = settings.WAQI_API_TOKEN
        if not token:
            return None
        url = f"{settings.WAQI_API_URL}/geo:{lat};{lon}/"
        try:
            client = self._get_http_client()
            resp = await client.get(url, params={"token": token}, timeout=5.0)
            resp.raise_for_status()
            body = resp.json()

            if body.get("status") != "ok":
                logger.debug("WAQI returned non-ok status: %s", body.get("status"))
                return None

            data = body.get("data") or {}
            city_data = data.get("city") or {}
            station_geo = city_data.get("geo")
            if not isinstance(station_geo, (list, tuple)) or len(station_geo) < 2:
                logger.debug("WAQI station missing coordinates; falling back to Open-Meteo")
                return None
            try:
                station_lat = float(station_geo[0])
                station_lon = float(station_geo[1])
            except (TypeError, ValueError):
                return None

            distance_km = _haversine_km(lat, lon, station_lat, station_lon)
            if distance_km > MAX_WAQI_STATION_DISTANCE_KM:
                logger.debug(
                    "WAQI station %r is %.1f km away (> %.0f km); falling back to Open-Meteo",
                    city_data.get("name"),
                    distance_km,
                    MAX_WAQI_STATION_DISTANCE_KM,
                )
                return None

            raw_aqi = data.get("aqi")
            if raw_aqi is None or (isinstance(raw_aqi, str) and raw_aqi == "-"):
                return None

            aqi = round(float(raw_aqi))
            iaqi = data.get("iaqi") or {}
            pm25 = float(iaqi["pm25"]["v"]) if "pm25" in iaqi else None
            pm10 = float(iaqi["pm10"]["v"]) if "pm10" in iaqi else None

            if pm25 is None and pm10 is None:
                pm25 = self._aqi_to_approx_pm25(aqi)
                pm10 = pm25

            if pm25 is None:
                pm25 = pm10 or 0.0
            if pm10 is None:
                pm10 = pm25

            dominant = str(data.get("dominentpol") or "pm25").upper().replace("25", "2.5")
            station_name = city_data.get("name") or ""
            time_data = data.get("time") or {}
            timestamp = time_data.get("iso") or time_data.get("s") or ""

            return _WAQIReading(
                aqi=aqi,
                pm25=round(pm25, 1),
                pm10=round(pm10, 1),
                dominant_pollutant=(
                    dominant if dominant in {"PM2.5", "PM10", "O3", "NO2", "SO2", "CO"} else "PM2.5"
                ),
                station_name=station_name,
                timestamp=timestamp,
            )
        except Exception as exc:
            logger.debug("WAQI fetch failed (falling back to Open-Meteo): %s", exc)
            return None

    @staticmethod
    def _aqi_to_approx_pm25(aqi: int) -> float:
        """Inverse EPA PM2.5->AQI estimate when a station reports aggregate AQI only."""
        for c_low, c_high, i_low, i_high in PM25_BREAKPOINTS:
            if i_low <= aqi <= i_high:
                return round(((aqi - i_low) / (i_high - i_low)) * (c_high - c_low) + c_low, 1)
        return round(max(0.0, (aqi - 301) / (500 - 301) * (500.4 - 250.5) + 250.5), 1)

    async def get_air_quality(
        self,
        lat: float,
        lon: float,
        city_hint: Optional[str] = None,
        country_hint: Optional[str] = None,
    ) -> AirQualitySnapshot:
        cache_key = f"aqi_{round(lat, 2)}_{round(lon, 2)}"
        cached = aqi_cache.get(cache_key)
        if cached:
            if city_hint and city_hint not in {"Current Location", "Detected Location"}:
                cached.city_name = city_hint
            if country_hint:
                cached.country = country_hint
            cached.is_cached = True
            return cached

        try:
            return await self._fetch_and_cache(lat, lon, city_hint, country_hint, cache_key)
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Live air quality data is temporarily unavailable. Please retry in a moment.",
            ) from exc

    async def _fetch_and_cache(
        self,
        lat: float,
        lon: float,
        city_hint: Optional[str],
        country_hint: Optional[str],
        cache_key: str,
    ) -> AirQualitySnapshot:
        snapshot = await self._build_snapshot(lat, lon, city_hint, country_hint)
        aqi_cache.set(cache_key, snapshot, settings.AQI_CACHE_TTL_SECONDS)
        return snapshot

    async def _build_snapshot(
        self,
        lat: float,
        lon: float,
        city_hint: Optional[str] = None,
        country_hint: Optional[str] = None,
    ) -> AirQualitySnapshot:
        om = await self._fetch_open_meteo_raw(lat, lon)
        waqi = await self._fetch_waqi_current(lat, lon)

        if waqi:
            current_aqi = waqi.aqi
            current_pm25 = waqi.pm25
            current_pm10 = waqi.pm10
            dominant_pollutant = waqi.dominant_pollutant
            data_source = "WAQI Government Ground Station"
            station_name = waqi.station_name
            timestamp = waqi.timestamp or om["current_time"]
        else:
            current_aqi = om["current_aqi"]
            current_pm25 = om["current_pm25"]
            current_pm10 = om["current_pm10"]
            dominant_pollutant = "PM2.5" if current_pm25 >= (current_pm10 * 0.5) else "PM10"
            data_source = "Open-Meteo Atmospheric Model"
            station_name = None
            timestamp = om["current_time"]

        category = calculate_us_aqi_category(current_aqi)
        meta = US_AQI_META[category]
        india_naqi = calculate_india_naqi(current_pm25, current_pm10)
        india_naqi_category = calculate_india_naqi_category(india_naqi)

        hourly_forecast, best_window = self._build_hourly_forecast(
            om["times"],
            om["pm25_vals"],
            om["pm10_vals"],
            om["us_aqi_vals"],
            om["start_idx"],
            current_aqi,
            current_pm25,
            current_pm10,
        )
        daily_forecast = self._build_daily_forecast(
            om["times"],
            om["pm25_vals"],
            om["pm10_vals"],
            om["us_aqi_vals"],
            current_pm25,
            current_pm10,
        )

        resolved_city = (city_hint or "").strip()
        resolved_country = (country_hint or "").strip()
        if (
            not resolved_city
            or resolved_city in {"Current Location", "Detected Location"}
            or not resolved_country
        ):
            rev_city, rev_country = await self.reverse_geocode(lat, lon)
            if not resolved_city or resolved_city in {"Current Location", "Detected Location"}:
                resolved_city = rev_city
            if not resolved_country:
                resolved_country = rev_country

        return AirQualitySnapshot(
            latitude=lat,
            longitude=lon,
            city_name=resolved_city,
            country=resolved_country,
            timestamp=timestamp or datetime.datetime.now().isoformat(),
            current_aqi=current_aqi,
            category=category,
            india_naqi=india_naqi,
            india_naqi_category=india_naqi_category,
            pm25=round(current_pm25, 1),
            pm10=round(current_pm10, 1),
            dominant_pollutant=dominant_pollutant,
            data_source=data_source,
            station_name=station_name,
            meta=meta,
            best_window_today=best_window,
            hourly_forecast=hourly_forecast,
            daily_forecast=daily_forecast,
            is_cached=False,
            is_fallback=False,
        )

    async def _fetch_open_meteo_raw(self, lat: float, lon: float) -> Dict[str, Any]:
        params: Dict[str, str | int | float] = {
            "latitude": lat,
            "longitude": lon,
            "current": "pm2_5,pm10,us_aqi",
            "hourly": "pm2_5,pm10,us_aqi",
            "timezone": "auto",
            "forecast_days": 3,
        }
        client = self._get_http_client()
        resp = await client.get(settings.OPEN_METEO_AQI_URL, params=params, timeout=6.0)
        resp.raise_for_status()
        data = resp.json()

        current = data.get("current", {}) or {}
        hourly = data.get("hourly", {}) or {}
        times = hourly.get("time", []) or []
        pm25_vals = hourly.get("pm2_5", []) or []
        pm10_vals = hourly.get("pm10", []) or []
        us_aqi_vals = hourly.get("us_aqi", []) or []

        current_time_str = str(current.get("time") or "")
        current_hour_prefix = current_time_str[:13] if len(current_time_str) >= 13 else ""
        start_idx = 0
        if current_hour_prefix and times:
            for idx, t_str in enumerate(times):
                if str(t_str)[:13] >= current_hour_prefix:
                    start_idx = idx
                    break

        if current.get("pm2_5") is not None:
            current_pm25 = float(current["pm2_5"])
        elif start_idx < len(pm25_vals) and pm25_vals[start_idx] is not None:
            current_pm25 = float(pm25_vals[start_idx])
        else:
            raise ValueError("Missing PM2.5 reading from Open-Meteo")

        if current.get("pm10") is not None:
            current_pm10 = float(current["pm10"])
        elif start_idx < len(pm10_vals) and pm10_vals[start_idx] is not None:
            current_pm10 = float(pm10_vals[start_idx])
        else:
            current_pm10 = current_pm25

        if current.get("us_aqi") is not None:
            current_aqi = round(float(current["us_aqi"]))
        elif start_idx < len(us_aqi_vals) and us_aqi_vals[start_idx] is not None:
            current_aqi = round(float(us_aqi_vals[start_idx]))
        else:
            current_aqi = pm25_to_us_aqi(current_pm25)

        return {
            "current_time": current_time_str,
            "current_aqi": current_aqi,
            "current_pm25": current_pm25,
            "current_pm10": current_pm10,
            "times": times,
            "pm25_vals": pm25_vals,
            "pm10_vals": pm10_vals,
            "us_aqi_vals": us_aqi_vals,
            "start_idx": start_idx,
        }

    @staticmethod
    def _build_hourly_forecast(
        times: list,
        pm25_vals: list,
        pm10_vals: list,
        us_aqi_vals: list,
        start_idx: int,
        current_aqi: int,
        current_pm25: float,
        current_pm10: float,
    ) -> Tuple[List[HourlyAQIPoint], Optional[SafeTimeWindow]]:
        hourly_forecast: List[HourlyAQIPoint] = []
        safe_hours: List[Tuple[str, int]] = []
        end_idx = min(start_idx + 24, len(times))
        for i in range(start_idx, end_idx):
            t_str = times[i]
            p25 = (
                float(pm25_vals[i])
                if (i < len(pm25_vals) and pm25_vals[i] is not None)
                else current_pm25
            )
            p10 = (
                float(pm10_vals[i])
                if (i < len(pm10_vals) and pm10_vals[i] is not None)
                else current_pm10
            )
            aqi = (
                round(float(us_aqi_vals[i]))
                if (i < len(us_aqi_vals) and us_aqi_vals[i] is not None)
                else pm25_to_us_aqi(p25)
            )
            naqi = calculate_india_naqi(p25, p10)

            is_safe = aqi <= 100 or (aqi < current_aqi * 0.8)
            if is_safe:
                safe_hours.append((t_str, aqi))

            hourly_forecast.append(
                HourlyAQIPoint(
                    time=t_str,
                    aqi=aqi,
                    india_naqi=naqi,
                    pm25=round(p25, 1),
                    pm10=round(p10, 1),
                    is_safe_window=is_safe,
                )
            )

        best_window = None
        if safe_hours:
            best_t, best_a = min(safe_hours, key=lambda x: x[1])
            start_hh = best_t[-5:] if len(best_t) >= 5 else "13:00"
            try:
                end_hour = (int(start_hh[:2]) + 2) % 24
                end_hh = f"{end_hour:02d}:{start_hh[3:5]}"
            except ValueError:
                end_hh = "15:00"
            best_window = SafeTimeWindow(
                start_time=start_hh,
                end_time=end_hh,
                expected_aqi=best_a,
                recommendation="Lowest forecasted outdoor particulate period over the next 24 hours.",
            )

        return hourly_forecast, best_window

    @staticmethod
    def _build_daily_forecast(
        times: list,
        pm25_vals: list,
        pm10_vals: list,
        us_aqi_vals: list,
        current_pm25: float,
        current_pm10: float,
    ) -> List[DailyAQISummary]:
        us_buckets: Dict[str, List[int]] = {}
        naqi_buckets: Dict[str, List[int]] = {}
        for i, t_str in enumerate(times):
            day_key = str(t_str)[:10]
            p25 = (
                float(pm25_vals[i])
                if (i < len(pm25_vals) and pm25_vals[i] is not None)
                else current_pm25
            )
            p10 = (
                float(pm10_vals[i])
                if (i < len(pm10_vals) and pm10_vals[i] is not None)
                else current_pm10
            )
            aqi = (
                round(float(us_aqi_vals[i]))
                if (i < len(us_aqi_vals) and us_aqi_vals[i] is not None)
                else pm25_to_us_aqi(p25)
            )
            us_buckets.setdefault(day_key, []).append(aqi)
            naqi_buckets.setdefault(day_key, []).append(calculate_india_naqi(p25, p10))

        daily_forecast: List[DailyAQISummary] = []
        for day_key in sorted(us_buckets.keys())[:3]:
            vals = us_buckets[day_key]
            naqi_vals = naqi_buckets[day_key]
            avg_a = round(sum(vals) / len(vals))
            daily_forecast.append(
                DailyAQISummary(
                    date=day_key,
                    avg_aqi=avg_a,
                    max_aqi=max(vals),
                    avg_india_naqi=round(sum(naqi_vals) / len(naqi_vals)),
                    max_india_naqi=max(naqi_vals),
                    dominant_category=calculate_us_aqi_category(avg_a),
                )
            )
        return daily_forecast

    async def geocode_city(self, query: str, count: int = 8) -> List[Dict[str, Any]]:
        """Predictive global city search powered by Open-Meteo Geocoding with 1h TTL cache."""
        clean_q = query.strip()
        if len(clean_q) < 2:
            return []

        capped_count = max(1, min(count, 15))
        cache_key = f"geo_{clean_q.lower()}_{capped_count}"
        cached = geocode_cache.get(cache_key)
        if cached is not None:
            return cached

        try:
            client = self._get_http_client()
            resp = await client.get(
                settings.OPEN_METEO_GEOCODING_URL,
                params={
                    "name": clean_q,
                    "count": capped_count,
                    "language": "en",
                    "format": "json",
                },
                timeout=4.0,
            )
            resp.raise_for_status()
            results = resp.json().get("results", []) or []
            formatted = [
                {
                    "name": r.get("name"),
                    "country": r.get("country", ""),
                    "latitude": r.get("latitude"),
                    "longitude": r.get("longitude"),
                    "admin1": r.get("admin1", ""),
                }
                for r in results
                if r.get("name")
                and r.get("latitude") is not None
                and r.get("longitude") is not None
            ]
            geocode_cache.set(cache_key, formatted, 3600)
            return formatted
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="City search service is temporarily unavailable.",
            ) from exc


aqi_service = AirQualityService()
