"""Routes for generating personalized clean air action plans with direct impact estimates."""

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.core.security import get_client_ip, rate_limiter, round_coordinates, sanitize_user_input
from app.models.plan import PersonalizedActionPlan
from app.models.profile import LifestyleProfile
from app.services.aqi_service import aqi_service
from app.services.gemini_service import gemini_service

router = APIRouter(prefix="/api", tags=["Action Plan"])


class PlanGenerationRequest(BaseModel):
    latitude: float = Field(default=28.61, ge=-90.0, le=90.0)
    longitude: float = Field(default=77.23, ge=-180.0, le=180.0)
    city_name: str = Field(default="Urban Area", max_length=100)
    profile: LifestyleProfile
    language: str = Field(default="en", description="'en' or 'hi'")


@router.post("/plan", response_model=PersonalizedActionPlan)
async def generate_plan(req: PlanGenerationRequest, request: Request) -> PersonalizedActionPlan:
    """
    Generates a personalized daily routine, indoor air hacks, and sustainable alternatives.
    Includes deterministic exposure reduction calculations and emissions saved.
    """
    if not rate_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please wait a minute before generating another plan.",
        )

    clean_city = sanitize_user_input(req.city_name, max_chars=100) or "Urban Area"
    clean_profile_city = sanitize_user_input(req.profile.city_name, max_chars=100) or clean_city
    sanitized_profile = req.profile.model_copy(update={"city_name": clean_profile_city})
    rounded_lat, rounded_lon = round_coordinates(req.latitude, req.longitude, precision=2)

    # Fetch current atmospheric conditions
    aqi_snapshot = await aqi_service.get_air_quality(rounded_lat, rounded_lon, city_hint=clean_city)

    # Generate grounded plan via Gemini or deterministic clinical rules engine
    return await gemini_service.generate_personalized_plan(
        aqi_data=aqi_snapshot, profile=sanitized_profile, language=req.language
    )
