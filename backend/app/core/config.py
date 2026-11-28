"""Application configuration and environment settings."""

import os
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central configuration for Shwaas AirAssist backend service."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "AirAssist - Shwaas API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # AI Engine Configuration: Google Gemini API
    GEMINI_API_KEY: str = Field(
        default_factory=lambda: os.getenv("GEMINI_API_KEY", os.getenv("GOOGLE_API_KEY", ""))
    )
    GEMINI_MODEL: str = Field(default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-2.5-flash"))
    GEMINI_TEMPERATURE: float = 0.2  # Low temperature for deterministic, factual health guidance

    # External APIs
    OPEN_METEO_AQI_URL: str = "https://air-quality-api.open-meteo.com/v1/air-quality"
    OPEN_METEO_GEOCODING_URL: str = "https://geocoding-api.open-meteo.com/v1/search"
    WAQI_API_TOKEN: str = Field(default_factory=lambda: os.getenv("WAQI_API_TOKEN", ""))
    WAQI_API_URL: str = "https://api.waqi.info/feed"

    # Optional Observability (free-tier Sentry hook; no-op when unset)
    SENTRY_DSN: str = Field(default_factory=lambda: os.getenv("SENTRY_DSN", ""))

    # Firebase Auth (optional project ID for strict token audience verification)
    FIREBASE_PROJECT_ID: str = Field(default_factory=lambda: os.getenv("FIREBASE_PROJECT_ID", ""))

    # Caching TTLs (seconds)
    AQI_CACHE_TTL_SECONDS: int = 900  # 15 minutes
    PLAN_CACHE_TTL_SECONDS: int = 1800  # 30 minutes

    # Security & Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 40
    MAX_REQUEST_SIZE_BYTES: int = 100_000  # 100 KB limit for payload safety
    CORS_ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ]


settings = Settings()
