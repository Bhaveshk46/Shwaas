"""Routes for real-time Air Quality data, predictive city search, and reverse geocoding."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query, Request, status

from app.core.security import get_client_ip, rate_limiter, round_coordinates, sanitize_user_input
from app.models.aqi import AirQualitySnapshot
from app.services.aqi_service import aqi_service

router = APIRouter(prefix="/api", tags=["Air Quality"])


@router.get("/aqi", response_model=AirQualitySnapshot)
async def get_air_quality(
    request: Request,
    lat: float = Query(..., ge=-90.0, le=90.0, description="Latitude in degrees"),
    lon: float = Query(..., ge=-180.0, le=180.0, description="Longitude in degrees"),
    city: Optional[str] = Query(None, max_length=100, description="Optional city name hint"),
    country: Optional[str] = Query(None, max_length=100, description="Optional country name hint"),
) -> AirQualitySnapshot:
    """
    Fetches real-time air quality metrics, US EPA AQI & India NAQI categories, safe hours, and 3-day outlook.
    Coordinates are rounded to 2 decimal places for location privacy.
    """
    if not rate_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please wait a minute before refreshing air data.",
        )
    safe_city = sanitize_user_input(city, max_chars=100) if city else None
    safe_country = sanitize_user_input(country, max_chars=100) if country else None
    rounded_lat, rounded_lon = round_coordinates(lat, lon, precision=2)
    return await aqi_service.get_air_quality(
        rounded_lat,
        rounded_lon,
        city_hint=safe_city,
        country_hint=safe_country,
    )


@router.get("/geocode", response_model=List[Dict[str, Any]])
async def geocode_city_search(
    q: str = Query(..., min_length=2, max_length=100, description="City name search query"),
    limit: int = Query(8, ge=1, le=15, description="Maximum suggestions to return"),
) -> List[Dict[str, Any]]:
    """Predictive city search backed by live Open-Meteo Geocoding."""
    return await aqi_service.geocode_city(q, count=limit)


@router.get("/reverse-geocode", response_model=Dict[str, str])
async def reverse_geocode_location(
    lat: float = Query(..., ge=-90.0, le=90.0, description="Latitude in degrees"),
    lon: float = Query(..., ge=-180.0, le=180.0, description="Longitude in degrees"),
) -> Dict[str, str]:
    """Resolves user GPS coordinates into their actual city/locality and country."""
    rounded_lat, rounded_lon = round_coordinates(lat, lon, precision=2)
    city, country = await aqi_service.reverse_geocode(rounded_lat, rounded_lon)
    return {"city_name": city, "country": country}
