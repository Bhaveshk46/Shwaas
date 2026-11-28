"""User lifestyle profile models, enums, and validation constraints."""

from enum import Enum
from typing import List

from pydantic import BaseModel, Field, field_validator


class CommuteMode(str, Enum):
    WALK_BICYCLE = "walk_bicycle"
    PUBLIC_TRANSIT = "public_transit"
    TWO_WHEELER = "two_wheeler"
    CAR_ICE = "car_ice"  # Petrol/Diesel car
    CAR_EV = "car_ev"  # Electric vehicle
    WORK_FROM_HOME = "work_from_home"


class HomeVentilation(str, Enum):
    WELL_SEALED = "well_sealed"  # Modern double-glazed / tight fit
    MODERATELY_DRAFTY = "moderately_drafty"  # Typical residential apartment
    OPEN_VENTILATED = "open_ventilated"  # Traditional or leaky windows / open balcony


class HomeType(str, Enum):
    APARTMENT_HIGH = "apartment_high"  # 4th floor or higher (above street dust layer)
    APARTMENT_LOW = "apartment_low"  # Ground to 3rd floor (near road resuspension)
    INDEPENDENT_HOUSE = "independent_house"
    SLUM_UNSEALED = "slum_unsealed"


class CookingFuel(str, Enum):
    ELECTRIC_INDUCTION = "electric_induction"
    LPG_PIPED_GAS = "lpg_piped_gas"
    BIOMASS_WOOD_COAL = "biomass_wood_coal"
    KEROSENE = "kerosene"


class BudgetTier(str, Enum):
    FREE_DIY = "free_diy"  # Taping, wet mopping, natural airflow timing ($0)
    LOW_BUDGET = "low_budget"  # Plants, basic N95, DIY box fan filter (<$30)
    MODERATE_PREMIUM = "moderate_premium"  # Commercial True HEPA purifier, smart seals


class HouseholdMemberType(str, Enum):
    CHILDREN = "children"
    ELDERLY = "elderly"
    PREGNANT = "pregnant"
    PETS = "pets"
    HEALTHY_ADULTS = "healthy_adults"


class HealthSensitivity(str, Enum):
    ASTHMA = "asthma"
    ALLERGIES = "allergies"
    CARDIOVASCULAR = "cardiovascular"
    COPD = "copd"
    NONE = "none"


class LifestyleProfile(BaseModel):
    """Validated user lifestyle profile passed to the impact engine and Gemini."""

    city_name: str = Field(default="Urban Resident", max_length=100)
    household_members: List[HouseholdMemberType] = Field(
        default=[HouseholdMemberType.HEALTHY_ADULTS], description="Household demographic mix"
    )
    health_sensitivities: List[HealthSensitivity] = Field(
        default=[HealthSensitivity.NONE], description="Specific medical vulnerabilities"
    )
    commute_mode: CommuteMode = CommuteMode.PUBLIC_TRANSIT
    daily_commute_km: float = Field(default=10.0, ge=0.0, le=100.0)
    home_type: HomeType = HomeType.APARTMENT_LOW
    ventilation: HomeVentilation = HomeVentilation.MODERATELY_DRAFTY
    purifier_owned: bool = False
    cooking_fuel: CookingFuel = CookingFuel.LPG_PIPED_GAS
    outdoor_work_hours: float = Field(default=1.0, ge=0.0, le=16.0)
    budget_tier: BudgetTier = BudgetTier.LOW_BUDGET

    @field_validator("household_members")
    @classmethod
    def ensure_household_members(cls, v: List[HouseholdMemberType]) -> List[HouseholdMemberType]:
        if not v:
            return [HouseholdMemberType.HEALTHY_ADULTS]
        return list(set(v))

    @field_validator("health_sensitivities")
    @classmethod
    def ensure_health_sensitivities(cls, v: List[HealthSensitivity]) -> List[HealthSensitivity]:
        if not v:
            return [HealthSensitivity.NONE]
        return list(set(v))
