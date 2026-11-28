"""Unit tests for deterministic impact calculation formulas, boundary conditions, and edge cases."""

from app.models.profile import (
    BudgetTier,
    CommuteMode,
    CookingFuel,
    HealthSensitivity,
    HomeType,
    HomeVentilation,
    HouseholdMemberType,
    LifestyleProfile,
)
from app.services.impact_calculator import (
    calculate_baseline_pm25_intake,
    compute_direct_impact,
)


def test_baseline_pm25_intake_typical_smog():
    """Tests typical urban smog day (PM2.5 = 150 µg/m³) with standard commuter profile."""
    profile = LifestyleProfile(
        city_name="Delhi NCR",
        household_members=[HouseholdMemberType.HEALTHY_ADULTS, HouseholdMemberType.CHILDREN],
        health_sensitivities=[HealthSensitivity.NONE],
        commute_mode=CommuteMode.TWO_WHEELER,
        daily_commute_km=15.0,
        home_type=HomeType.APARTMENT_LOW,
        ventilation=HomeVentilation.MODERATELY_DRAFTY,
        purifier_owned=False,
        cooking_fuel=CookingFuel.LPG_PIPED_GAS,
        outdoor_work_hours=2.0,
        budget_tier=BudgetTier.LOW_BUDGET,
    )

    total_ug, indoor_ug, commute_ug, outdoor_ug = calculate_baseline_pm25_intake(150.0, profile)

    # Sanity checks based on human breathing rates and hours
    assert total_ug > 0.0
    assert indoor_ug > 0.0
    assert commute_ug > 0.0
    assert outdoor_ug > 0.0
    # Two-wheeler in rush hour has high concentration
    assert commute_ug > 100.0


def test_impact_zero_ambient_aqi_edge_case():
    """Tests clean air / zero ambient particulate edge case."""
    profile = LifestyleProfile(
        commute_mode=CommuteMode.WALK_BICYCLE, daily_commute_km=5.0, purifier_owned=True
    )

    impact = compute_direct_impact(0.0, profile)
    # Dose should be minimal or safe baseline without negative numbers or division by zero
    assert impact.baseline_inhaled_pm25_ug_day >= 0.0
    assert impact.optimized_inhaled_pm25_ug_day >= 0.0
    assert 0.0 <= impact.pm25_exposure_cut_pct <= 100.0


def test_impact_extreme_hazardous_aqi_edge_case():
    """Tests extreme hazardous smog day (PM2.5 = 650 µg/m³, beyond scale)."""
    profile = LifestyleProfile(
        household_members=[HouseholdMemberType.CHILDREN, HouseholdMemberType.ELDERLY],
        health_sensitivities=[HealthSensitivity.ASTHMA],
        commute_mode=CommuteMode.CAR_ICE,
        daily_commute_km=25.0,
        home_type=HomeType.INDEPENDENT_HOUSE,
        ventilation=HomeVentilation.OPEN_VENTILATED,
        purifier_owned=False,
        cooking_fuel=CookingFuel.BIOMASS_WOOD_COAL,
        outdoor_work_hours=4.0,
        budget_tier=BudgetTier.MODERATE_PREMIUM,
    )

    impact = compute_direct_impact(650.0, profile)

    # Massive dose, but capped percentage within physical bounds (< 95%)
    assert impact.baseline_inhaled_pm25_ug_day > 3000.0
    assert impact.optimized_inhaled_pm25_ug_day < impact.baseline_inhaled_pm25_ug_day
    assert 40.0 <= impact.pm25_exposure_cut_pct <= 92.0
    assert impact.pm25_intake_avoided_ug_day > 1000.0
    # Biomass + car commute gives substantial CO2 savings
    assert impact.co2_emissions_saved_kg_week > 10.0


def test_zero_commute_work_from_home():
    """Tests work-from-home user with 0 km daily commute."""
    profile = LifestyleProfile(
        commute_mode=CommuteMode.WORK_FROM_HOME,
        daily_commute_km=0.0,
        home_type=HomeType.APARTMENT_HIGH,
        ventilation=HomeVentilation.WELL_SEALED,
        purifier_owned=True,
        outdoor_work_hours=0.0,
    )

    impact = compute_direct_impact(120.0, profile)
    assert impact.baseline_inhaled_pm25_ug_day > 0.0
    # Exposure reduction should be achieved through indoor filtration and timing
    assert impact.pm25_exposure_cut_pct >= 0.0


def test_purifier_ownership_difference():
    """Verifies that owned purifier starts from lower baseline and yields realistic incremental gain."""
    prof_no_purifier = LifestyleProfile(
        purifier_owned=False, ventilation=HomeVentilation.MODERATELY_DRAFTY
    )
    prof_with_purifier = LifestyleProfile(
        purifier_owned=True, ventilation=HomeVentilation.MODERATELY_DRAFTY
    )

    base_no, _, _, _ = calculate_baseline_pm25_intake(100.0, prof_no_purifier)
    base_with, _, _, _ = calculate_baseline_pm25_intake(100.0, prof_with_purifier)

    assert base_with < base_no


def test_formula_step_explanations_populated():
    """Ensures 'How we calculated this' expander data is fully populated and cites sources."""
    profile = LifestyleProfile()
    impact = compute_direct_impact(100.0, profile)

    assert len(impact.calculation_steps) == 4
    for step in impact.calculation_steps:
        assert step.step_title
        assert step.formula_symbolic
        assert step.calculated_value
        assert step.scientific_citation
