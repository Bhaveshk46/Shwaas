"""Integration tests for FastAPI endpoints with mocked Open-Meteo and WAQI services."""

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_check_endpoint():
    """Verifies /api/health returns 200 and explicit US AQI standard label."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["aqi_standard"] == "US EPA Standard (0-500 scale)"
    assert "gemini_model" in data


def test_get_aqi_waqi_primary_open_meteo_forecast():
    """Tests /api/aqi using WAQI for current reading and Open-Meteo for forecasts."""
    from app.core.cache import aqi_cache

    aqi_cache.clear()

    fake_open_meteo = {
        "current": {"time": "2026-11-28T03:00", "pm2_5": 112.4, "pm10": 168.0, "us_aqi": 180},
        "hourly": {
            "time": [f"2026-11-28T{h:02d}:00" for h in range(24)]
            + [f"2026-11-29T{h:02d}:00" for h in range(24)]
            + [f"2026-11-30T{h:02d}:00" for h in range(24)],
            "pm2_5": [110.0 + (h % 5) for h in range(72)],
            "pm10": [165.0 + (h % 5) for h in range(72)],
            "us_aqi": [180 - (20 if h % 24 == 14 else 0) for h in range(72)],
        },
    }

    fake_waqi = {
        "status": "ok",
        "data": {
            "aqi": 195,
            "iaqi": {
                "pm25": {"v": 125.3},
                "pm10": {"v": 180.0},
            },
            "dominentpol": "pm25",
            "city": {
                "name": "CPCB Station, Anand Vihar, Delhi",
                "geo": [28.65, 77.31],
            },
            "time": {
                "s": "2026-11-28 03:00:00",
                "iso": "2026-11-28T03:00:00+05:30",
            },
        },
    }

    call_count = {"n": 0}

    def side_effect_get(url, **kwargs):
        call_count["n"] += 1
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.raise_for_status = lambda: None
        if "waqi.info" in str(url):
            mock_resp.json = lambda: fake_waqi
        else:
            mock_resp.json = lambda: fake_open_meteo
        return mock_resp

    from app.core.config import settings

    with (
        patch.object(settings, "WAQI_API_TOKEN", "ci-mock-waqi-token"),
        patch("httpx.AsyncClient.get", side_effect=side_effect_get),
    ):
        response = client.get("/api/aqi?lat=28.61&lon=77.23&city=Delhi&country=India")
        assert response.status_code == 200
        data = response.json()
        # Current reading should come from WAQI ground station
        assert data["current_aqi"] == 195
        assert data["pm25"] == 125.3
        assert data["pm10"] == 180.0
        assert data["india_naqi"] > 0
        assert data["india_naqi_category"]
        assert data["data_source"] == "WAQI Government Ground Station"
        assert "CPCB" in (data.get("station_name") or "")
        assert data["is_fallback"] is False
        # Hourly forecast should still come from Open-Meteo
        assert data["hourly_forecast"][0]["time"] == "2026-11-28T03:00"
        assert data["hourly_forecast"][0]["india_naqi"] is not None
        assert data["aqi_standard"] == "US EPA Standard (0-500 scale)"
        assert "content-security-policy" in {k.lower() for k in response.headers.keys()}


def test_us_aqi_and_india_naqi_conversions():
    """Tests US EPA AQI and India CPCB NAQI mathematical breakpoint conversions."""
    from app.models.aqi import IndiaNAQICategory, calculate_india_naqi_category
    from app.services.aqi_service import (
        calculate_india_naqi,
        pm10_to_india_naqi,
        pm25_to_india_naqi,
        pm25_to_us_aqi,
    )

    # US EPA breakpoints
    assert pm25_to_us_aqi(0.0) == 0
    assert pm25_to_us_aqi(12.0) == 50
    assert pm25_to_us_aqi(55.4) == 150
    assert pm25_to_us_aqi(150.4) == 200

    # India CPCB NAQI breakpoints (PM2.5 + PM10 max sub-index rule)
    assert pm25_to_india_naqi(30.0) == 50
    assert pm25_to_india_naqi(60.0) == 100
    assert pm25_to_india_naqi(120.0) == 300
    assert pm10_to_india_naqi(100.0) == 100
    assert pm10_to_india_naqi(250.0) == 200
    assert calculate_india_naqi(60.0, 260.0) > 200  # PM10 dominates when coarse dust high
    assert calculate_india_naqi_category(45) == IndiaNAQICategory.GOOD
    assert calculate_india_naqi_category(90) == IndiaNAQICategory.SATISFACTORY
    assert calculate_india_naqi_category(180) == IndiaNAQICategory.MODERATE
    assert calculate_india_naqi_category(260) == IndiaNAQICategory.POOR
    assert calculate_india_naqi_category(350) == IndiaNAQICategory.VERY_POOR
    assert calculate_india_naqi_category(420) == IndiaNAQICategory.SEVERE


def test_get_aqi_falls_back_to_open_meteo_when_waqi_fails():
    """When WAQI is unavailable, current reading falls back to Open-Meteo model."""
    from app.core.cache import aqi_cache

    aqi_cache.clear()

    fake_open_meteo = {
        "current": {"time": "2026-11-28T03:00", "pm2_5": 112.4, "pm10": 168.0, "us_aqi": 180},
        "hourly": {
            "time": [f"2026-11-28T{h:02d}:00" for h in range(24)]
            + [f"2026-11-29T{h:02d}:00" for h in range(24)]
            + [f"2026-11-30T{h:02d}:00" for h in range(24)],
            "pm2_5": [110.0 + (h % 5) for h in range(72)],
            "pm10": [165.0 + (h % 5) for h in range(72)],
            "us_aqi": [180 - (20 if h % 24 == 14 else 0) for h in range(72)],
        },
    }

    def side_effect_get(url, **kwargs):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.raise_for_status = lambda: None
        if "waqi.info" in str(url):
            # Simulate WAQI failure
            raise Exception("WAQI timeout")
        mock_resp.json = lambda: fake_open_meteo
        return mock_resp

    from app.core.config import settings

    with (
        patch.object(settings, "WAQI_API_TOKEN", "ci-mock-waqi-token"),
        patch("httpx.AsyncClient.get", side_effect=side_effect_get),
    ):
        response = client.get("/api/aqi?lat=28.61&lon=77.23&city=Delhi&country=India")
        assert response.status_code == 200
        data = response.json()
        # Falls back to Open-Meteo for current reading
        assert data["current_aqi"] == 180
        assert data["pm25"] == 112.4
        assert data["data_source"] == "Open-Meteo Atmospheric Model"
        assert data["station_name"] is None


def test_get_aqi_rejects_distant_waqi_station():
    """When WAQI returns a station far away (e.g. demo token Delhi for Panvel), fall back to Open-Meteo."""
    from app.core.cache import aqi_cache
    from app.core.config import settings

    aqi_cache.clear()

    fake_open_meteo = {
        "current": {"time": "2026-11-28T12:00", "pm2_5": 54.8, "pm10": 55.5, "us_aqi": 163},
        "hourly": {
            "time": [f"2026-11-28T{h:02d}:00" for h in range(24)],
            "pm2_5": [54.8 for _ in range(24)],
            "pm10": [55.5 for _ in range(24)],
            "us_aqi": [163 for _ in range(24)],
        },
    }

    # Simulated WAQI demo response returning Najafgarh, Delhi (~1150 km from Panvel)
    fake_distant_waqi = {
        "status": "ok",
        "data": {
            "aqi": 169,
            "iaqi": {"pm25": {"v": 169}},
            "dominentpol": "pm25",
            "city": {
                "name": "Bramprakash Ayurvedic Hospital, Najafgarh, Delhi, Delhi, India",
                "geo": [28.61, 77.03],
            },
            "time": {"iso": "2026-11-28T12:00:00+05:30"},
        },
    }

    def side_effect_get(url, **kwargs):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.raise_for_status = lambda: None
        if "waqi.info" in str(url):
            mock_resp.json = lambda: fake_distant_waqi
        else:
            mock_resp.json = lambda: fake_open_meteo
        return mock_resp

    with (
        patch.object(settings, "WAQI_API_TOKEN", "demo"),
        patch("httpx.AsyncClient.get", side_effect=side_effect_get),
    ):
        response = client.get("/api/aqi?lat=18.99&lon=73.11&city=Panvel&country=India")
        assert response.status_code == 200
        data = response.json()
        assert data["city_name"] == "Panvel"
        assert data["current_aqi"] == 163
        assert data["pm25"] == 54.8
        assert data["data_source"] == "Open-Meteo Atmospheric Model"
        assert data["station_name"] is None


def test_geocode_city_search_endpoint():
    """Tests /api/geocode endpoint returns live Open-Meteo style predictions and caches results."""
    from app.core.cache import geocode_cache

    geocode_cache.clear()
    fake_geo = {
        "results": [
            {
                "name": "Delhi",
                "country": "India",
                "admin1": "Delhi",
                "latitude": 28.65,
                "longitude": 77.23,
            }
        ]
    }
    with patch("httpx.AsyncClient.get") as mock_get:
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.raise_for_status = lambda: None
        mock_resp.json = lambda: fake_geo
        mock_get.return_value = mock_resp

        response = client.get("/api/geocode?q=delhi&limit=5")
        assert response.status_code == 200
        results = response.json()
        assert isinstance(results, list)
        assert len(results) == 1
        assert results[0]["name"] == "Delhi"
        assert results[0]["admin1"] == "Delhi"

        # Second call hits geocode TTL cache without calling upstream HTTP again
        response_cached = client.get("/api/geocode?q=delhi&limit=5")
        assert response_cached.status_code == 200
        assert mock_get.call_count == 1


def test_generate_plan_endpoint():
    """Tests POST /api/plan returns full plan and impact calculation."""
    payload = {
        "latitude": 28.61,
        "longitude": 77.23,
        "city_name": "New Delhi",
        "language": "en",
        "profile": {
            "city_name": "New Delhi",
            "household_members": ["children", "elderly"],
            "health_sensitivities": ["asthma"],
            "commute_mode": "public_transit",
            "daily_commute_km": 10.0,
            "home_type": "apartment_low",
            "ventilation": "moderately_drafty",
            "purifier_owned": False,
            "cooking_fuel": "lpg_piped_gas",
            "outdoor_work_hours": 1.0,
            "budget_tier": "low_budget",
        },
    }
    response = client.post("/api/plan", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "summary_headline" in data
    assert "direct_impact" in data
    impact = data["direct_impact"]
    assert "baseline_inhaled_pm25_ug_day" in impact
    assert "pm25_exposure_cut_pct" in impact
    assert "calculation_steps" in impact
    assert len(data["daily_routines"]) > 0
    assert len(data["indoor_hacks"]) > 0
    assert len(data["sustainable_alternatives"]) > 0
    assert "medical_disclaimer" in data


def test_grounded_chat_endpoint():
    """Tests POST /api/chat with child safety query."""
    payload = {
        "message": "Is it safe for my child to play outdoors in the evening?",
        "current_aqi": 220,
        "city_name": "Delhi",
        "language": "en",
    }
    response = client.post("/api/chat", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "reply" in data
    assert "suggested_followups" in data
