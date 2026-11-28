"""System health, readiness, status, and environment inspection routes."""

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.services.community_store import community_store

router = APIRouter(prefix="/api", tags=["Health"])


@router.get("/health")
async def health_check():
    """Liveness probe: returns process health status and active configuration."""
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "environment": settings.ENVIRONMENT,
        "ai_engine": "Google Gemini",
        "gemini_configured": bool(settings.GEMINI_API_KEY),
        "gemini_model": settings.GEMINI_MODEL,
        "waqi_configured": bool(settings.WAQI_API_TOKEN),
        "rate_limiting": "active",
        "aqi_standard": "US EPA Standard (0-500 scale)",
    }


@router.get("/ready")
async def readiness_check():
    """Readiness probe: verifies SQLite storage is reachable and responsive."""
    try:
        with community_store._connect() as conn:
            conn.execute("SELECT 1").fetchone()
        return {
            "status": "ready",
            "database": "sqlite",
            "environment": settings.ENVIRONMENT,
        }
    except Exception:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "database": "unavailable"},
        )
