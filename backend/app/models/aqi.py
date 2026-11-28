"""Air Quality Index (AQI) models, US EPA standard thresholds, and pollutant metrics."""

from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field


class US_AQICategory(str, Enum):
    """Standard US EPA Air Quality Index Categories with explicit naming."""

    GOOD = "Good"
    MODERATE = "Moderate"
    UNHEALTHY_SENSITIVE = "Unhealthy for Sensitive Groups"
    UNHEALTHY = "Unhealthy"
    VERY_UNHEALTHY = "Very Unhealthy"
    HAZARDOUS = "Hazardous"


class IndiaNAQICategory(str, Enum):
    """Official India CPCB National Air Quality Index (NAQI) Categories."""

    GOOD = "Good"
    SATISFACTORY = "Satisfactory"
    MODERATE = "Moderately Polluted"
    POOR = "Poor"
    VERY_POOR = "Very Poor"
    SEVERE = "Severe"


def calculate_india_naqi_category(naqi_value: int) -> IndiaNAQICategory:
    """Determines official CPCB India NAQI Category (0-500 scale)."""
    if naqi_value <= 50:
        return IndiaNAQICategory.GOOD
    if naqi_value <= 100:
        return IndiaNAQICategory.SATISFACTORY
    if naqi_value <= 200:
        return IndiaNAQICategory.MODERATE
    if naqi_value <= 300:
        return IndiaNAQICategory.POOR
    if naqi_value <= 400:
        return IndiaNAQICategory.VERY_POOR
    return IndiaNAQICategory.SEVERE


class AQISeverityMeta(BaseModel):
    """Metadata for UI accessibility (Color tokens, labels, and iconography)."""

    category: US_AQICategory
    min_aqi: int
    max_aqi: int
    color_token: str
    icon_name: str
    health_headline: str
    general_guidance: str
    vulnerable_guidance: str


# Explicit US AQI EPA Standard Breakpoints table
US_AQI_META: dict[US_AQICategory, AQISeverityMeta] = {
    US_AQICategory.GOOD: AQISeverityMeta(
        category=US_AQICategory.GOOD,
        min_aqi=0,
        max_aqi=50,
        color_token="aqi-good",  # #15803D Deep Mint
        icon_name="Smile",
        health_headline="Air quality is satisfactory",
        general_guidance="Air quality is considered satisfactory, and air pollution poses little or no risk.",
        vulnerable_guidance="Safe for all daily outdoor activities.",
    ),
    US_AQICategory.MODERATE: AQISeverityMeta(
        category=US_AQICategory.MODERATE,
        min_aqi=51,
        max_aqi=100,
        color_token="aqi-moderate",  # #A16207 Goldenrod
        icon_name="AlertTriangle",
        health_headline="Acceptable air quality",
        general_guidance="Air quality is acceptable; however, some pollutants may be a moderate health concern for a very small number of individuals.",
        vulnerable_guidance="Unusually sensitive people should consider reducing prolonged or heavy outdoor exertion.",
    ),
    US_AQICategory.UNHEALTHY_SENSITIVE: AQISeverityMeta(
        category=US_AQICategory.UNHEALTHY_SENSITIVE,
        min_aqi=101,
        max_aqi=150,
        color_token="aqi-sensitive",  # #C2410C Coral Orange
        icon_name="ShieldAlert",
        health_headline="Sensitive groups may experience health effects",
        general_guidance="Members of sensitive groups may experience health effects. The general public is less likely to be affected.",
        vulnerable_guidance="Children, elderly, and people with respiratory or heart disease should reduce prolonged outdoor exertion.",
    ),
    US_AQICategory.UNHEALTHY: AQISeverityMeta(
        category=US_AQICategory.UNHEALTHY,
        min_aqi=151,
        max_aqi=200,
        color_token="aqi-unhealthy",  # #B91C1C Crimson Red
        icon_name="Mask",
        health_headline="Everyone may begin to experience health effects",
        general_guidance="Everyone may begin to experience health effects; members of sensitive groups may experience more serious health effects.",
        vulnerable_guidance="Avoid prolonged outdoor exertion. Wear a well-fitted N95 mask if outdoors.",
    ),
    US_AQICategory.VERY_UNHEALTHY: AQISeverityMeta(
        category=US_AQICategory.VERY_UNHEALTHY,
        min_aqi=201,
        max_aqi=300,
        color_token="aqi-very-unhealthy",  # #6B21A8 Deep Purple
        icon_name="Biohazard",
        health_headline="Health alert: The risk of health effects is increased for everyone",
        general_guidance="Health alert: The risk of health effects is increased for everyone in the community.",
        vulnerable_guidance="Children, seniors, and sensitive groups should remain indoors and keep activity levels low.",
    ),
    US_AQICategory.HAZARDOUS: AQISeverityMeta(
        category=US_AQICategory.HAZARDOUS,
        min_aqi=301,
        max_aqi=500,
        color_token="aqi-hazardous",  # #4C0519 Dark Maroon
        icon_name="Siren",
        health_headline="Health warning of emergency conditions",
        general_guidance="Emergency conditions. The entire population is more likely to be affected by severe respiratory irritation.",
        vulnerable_guidance="Everyone must avoid all outdoor physical activity. Seal windows and run air purifiers.",
    ),
}


def calculate_us_aqi_category(aqi_value: int) -> US_AQICategory:
    """Determines the EPA AQI Category based on numerical AQI (0 to 500+)."""
    if aqi_value <= 50:
        return US_AQICategory.GOOD
    elif aqi_value <= 100:
        return US_AQICategory.MODERATE
    elif aqi_value <= 150:
        return US_AQICategory.UNHEALTHY_SENSITIVE
    elif aqi_value <= 200:
        return US_AQICategory.UNHEALTHY
    elif aqi_value <= 300:
        return US_AQICategory.VERY_UNHEALTHY
    else:
        return US_AQICategory.HAZARDOUS


class HourlyAQIPoint(BaseModel):
    """Forecast point for a specific hour."""

    time: str
    aqi: int
    india_naqi: Optional[int] = None
    pm25: float
    pm10: float
    is_safe_window: bool


class DailyAQISummary(BaseModel):
    """Multi-day forecast summary."""

    date: str
    avg_aqi: int
    max_aqi: int
    avg_india_naqi: Optional[int] = None
    max_india_naqi: Optional[int] = None
    dominant_category: US_AQICategory


class SafeTimeWindow(BaseModel):
    """Identified daily window with lowest particulate pollution."""

    start_time: str
    end_time: str
    expected_aqi: int
    recommendation: str


class AirQualitySnapshot(BaseModel):
    """Full live air snapshot returned to the client."""

    latitude: float
    longitude: float
    city_name: str
    country: str
    timestamp: str
    aqi_standard: str = "US EPA Standard (0-500 scale)"
    current_aqi: int
    category: US_AQICategory
    india_naqi: int = 0
    india_naqi_category: IndiaNAQICategory = IndiaNAQICategory.MODERATE
    pm25: float = Field(description="PM2.5 particulate concentration in µg/m³")
    pm10: float = Field(description="PM10 particulate concentration in µg/m³")
    dominant_pollutant: str = "PM2.5"
    data_source: str = Field(
        default="Open-Meteo Atmospheric Model", description="Origin of the current AQI reading"
    )
    station_name: Optional[str] = Field(
        default=None, description="Ground station name when sourced from WAQI"
    )
    meta: AQISeverityMeta
    best_window_today: Optional[SafeTimeWindow] = None
    hourly_forecast: List[HourlyAQIPoint] = []
    daily_forecast: List[DailyAQISummary] = []
    is_cached: bool = False
    is_fallback: bool = False
