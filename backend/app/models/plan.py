"""Personalized plan and impact computation response schemas."""

from enum import Enum
from typing import List

from pydantic import BaseModel, Field


class RoutineWindowSafety(str, Enum):
    SAFE_WINDOW = "safe_window"
    MODERATE_RISK = "moderate_risk"
    HIGH_RISK_AVOID = "high_risk_avoid"


class DailyRoutineSlot(BaseModel):
    """A tailored schedule recommendation for a specific part of the day."""

    time_window: str = Field(description="e.g. 06:00 - 08:30")
    activity_title: str
    safety_status: RoutineWindowSafety
    action_guidance: str
    is_outdoor_recommended: bool
    scientific_rationale: str


class IndoorAirHack(BaseModel):
    """Indoor air quality intervention actionable within the user's budget."""

    title: str
    category: str = Field(description="Ventilation, Filtration, or Emission Reduction")
    budget_tier: str
    instructions: str
    materials_needed: List[str]
    expected_pm25_reduction_pct: int
    source_reference: str


class SustainableAlternative(BaseModel):
    """Lifestyle swap that reduces ambient smog or household exposure."""

    current_practice: str
    suggested_alternative: str
    personal_benefit: str
    community_benefit: str
    emissions_saved_note: str


class FormulaStepExplanation(BaseModel):
    """Documented mathematical step for the 'How we calculated this' expander."""

    step_title: str
    formula_symbolic: str
    variables_applied: str
    calculated_value: str
    scientific_citation: str


class DirectImpactEstimate(BaseModel):
    """
    The core impact explainer data.
    Computed deterministically by pure backend mathematical functions.
    Gemini is strictly bound to explain these exact figures without fabricating numbers.
    """

    baseline_inhaled_pm25_ug_day: float = Field(
        description="Estimated current daily PM2.5 inhaled intake under default routine (µg/day)"
    )
    optimized_inhaled_pm25_ug_day: float = Field(
        description="Estimated daily PM2.5 intake after applying Shwaas routine and indoor hacks (µg/day)"
    )
    pm25_exposure_cut_pct: float = Field(
        description="Percentage reduction in personal PM2.5 lung intake (0-100%)"
    )
    pm25_intake_avoided_ug_day: float = Field(
        description="Total micrograms of fine particulate matter avoided per day"
    )
    co2_emissions_saved_kg_week: float = Field(
        description="Estimated kilograms of CO2 avoided per week through commute and energy swaps"
    )
    smog_precursor_avoided_g_week: float = Field(
        description="Grams of NOx/VOC and direct soot avoided from personal choices"
    )
    confidence_interval: str = "Estimated variance: ±15% based on indoor microclimate dynamics"
    calculation_steps: List[FormulaStepExplanation] = []
    formula_methodology_note: str = (
        "Calculated using the EPA Intake Fraction model, LBNL indoor/outdoor infiltration ratios, "
        "and WHO average respiratory minute volumes."
    )


class PersonalizedActionPlan(BaseModel):
    """Comprehensive response combining live AQI, profile, impact, and grounded guidance."""

    plan_id: str
    city_name: str
    current_aqi: int
    aqi_category: str
    summary_headline: str
    direct_impact: DirectImpactEstimate
    daily_routines: List[DailyRoutineSlot]
    indoor_hacks: List[IndoorAirHack]
    sustainable_alternatives: List[SustainableAlternative]
    vulnerable_group_alerts: List[str] = []
    medical_disclaimer: str = (
        "AirAssist (Shwaas) provides health and environmental risk reduction guidance based on "
        "atmospheric models. It is not a substitute for clinical medical advice, formal diagnosis, "
        "or treatment."
    )
    generated_at: str
    ai_model_used: str
