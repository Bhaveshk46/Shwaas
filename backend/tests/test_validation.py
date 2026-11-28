"""Validation tests for Pydantic models and coordinate boundaries."""

import pytest
from pydantic import ValidationError

from app.api.routes_plan import PlanGenerationRequest
from app.models.chat import GroundedChatRequest
from app.models.profile import BudgetTier, CommuteMode, LifestyleProfile


def test_valid_lifestyle_profile():
    profile = LifestyleProfile(
        city_name="Jaipur",
        commute_mode=CommuteMode.PUBLIC_TRANSIT,
        daily_commute_km=12.5,
        budget_tier=BudgetTier.FREE_DIY,
    )
    assert profile.daily_commute_km == 12.5
    assert profile.budget_tier == BudgetTier.FREE_DIY


def test_invalid_commute_km_bounds():
    with pytest.raises(ValidationError):
        LifestyleProfile(daily_commute_km=-5.0)

    with pytest.raises(ValidationError):
        LifestyleProfile(daily_commute_km=150.0)


def test_invalid_outdoor_work_hours_bounds():
    with pytest.raises(ValidationError):
        LifestyleProfile(outdoor_work_hours=25.0)


def test_plan_generation_request_coordinate_bounds():
    # Valid
    req = PlanGenerationRequest(latitude=28.61, longitude=77.23, profile=LifestyleProfile())
    assert req.latitude == 28.61

    # Invalid latitude
    with pytest.raises(ValidationError):
        PlanGenerationRequest(latitude=95.0, longitude=77.23, profile=LifestyleProfile())

    # Invalid longitude
    with pytest.raises(ValidationError):
        PlanGenerationRequest(latitude=28.61, longitude=195.0, profile=LifestyleProfile())


def test_chat_message_validation():
    # Message too long (> 500 chars)
    with pytest.raises(ValidationError):
        GroundedChatRequest(message="A" * 501, current_aqi=150)

    # Negative AQI
    with pytest.raises(ValidationError):
        GroundedChatRequest(message="Is it safe?", current_aqi=-10)
