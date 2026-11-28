export type US_AQICategory =
  | "Good"
  | "Moderate"
  | "Unhealthy for Sensitive Groups"
  | "Unhealthy"
  | "Very Unhealthy"
  | "Hazardous";

export type AqiScale = "us" | "india";

export type India_NAQICategory =
  "Good" | "Satisfactory" | "Moderately Polluted" | "Poor" | "Very Poor" | "Severe";

export interface AQISeverityMeta {
  category: US_AQICategory;
  min_aqi: number;
  max_aqi: number;
  color_token: string;
  icon_name: string;
  health_headline: string;
  general_guidance: string;
  vulnerable_guidance: string;
}

export interface HourlyAQIPoint {
  time: string;
  aqi: number;
  india_naqi?: number;
  pm25: number;
  pm10: number;
  is_safe_window: boolean;
}

export interface DailyAQISummary {
  date: string;
  avg_aqi: number;
  max_aqi: number;
  avg_india_naqi?: number;
  max_india_naqi?: number;
  dominant_category: US_AQICategory;
}

export interface SafeTimeWindow {
  start_time: string;
  end_time: string;
  expected_aqi: number;
  recommendation: string;
}

export interface AirQualitySnapshot {
  latitude: number;
  longitude: number;
  city_name: string;
  country: string;
  timestamp: string;
  aqi_standard: string;
  current_aqi: number;
  india_naqi?: number;
  india_naqi_category?: India_NAQICategory | string;
  category: US_AQICategory;
  pm25: number;
  pm10: number;
  dominant_pollutant: string;
  data_source?: string;
  station_name?: string | null;
  meta: AQISeverityMeta;
  best_window_today: SafeTimeWindow | null;
  hourly_forecast: HourlyAQIPoint[];
  daily_forecast: DailyAQISummary[];
  is_cached: boolean;
  is_fallback: boolean;
}

export type CommuteMode =
  "walk_bicycle" | "public_transit" | "two_wheeler" | "car_ice" | "car_ev" | "work_from_home";

export type HomeVentilation = "well_sealed" | "moderately_drafty" | "open_ventilated";

export type HomeType = "apartment_high" | "apartment_low" | "independent_house" | "slum_unsealed";

export type CookingFuel = "electric_induction" | "lpg_piped_gas" | "biomass_wood_coal" | "kerosene";

export type BudgetTier = "free_diy" | "low_budget" | "moderate_premium";

export type HouseholdMemberType = "children" | "elderly" | "pregnant" | "pets" | "healthy_adults";

export type HealthSensitivity = "asthma" | "allergies" | "cardiovascular" | "copd" | "none";

export interface LifestyleProfile {
  city_name: string;
  household_members: HouseholdMemberType[];
  health_sensitivities: HealthSensitivity[];
  commute_mode: CommuteMode;
  daily_commute_km: number;
  home_type: HomeType;
  ventilation: HomeVentilation;
  purifier_owned: boolean;
  cooking_fuel: CookingFuel;
  outdoor_work_hours: number;
  budget_tier: BudgetTier;
}

export interface FormulaStepExplanation {
  step_title: string;
  formula_symbolic: string;
  variables_applied: string;
  calculated_value: string;
  scientific_citation: string;
}

export interface DirectImpactEstimate {
  baseline_inhaled_pm25_ug_day: number;
  optimized_inhaled_pm25_ug_day: number;
  pm25_exposure_cut_pct: number;
  pm25_intake_avoided_ug_day: number;
  co2_emissions_saved_kg_week: number;
  smog_precursor_avoided_g_week: number;
  confidence_interval: string;
  calculation_steps: FormulaStepExplanation[];
  formula_methodology_note: string;
}

export interface DailyRoutineSlot {
  time_window: string;
  activity_title: string;
  safety_status: "safe_window" | "moderate_risk" | "high_risk_avoid";
  action_guidance: string;
  is_outdoor_recommended: boolean;
  scientific_rationale: string;
}

export interface IndoorAirHack {
  title: string;
  category: string;
  budget_tier: string;
  instructions: string;
  materials_needed: string[];
  expected_pm25_reduction_pct: number;
  source_reference: string;
}

export interface SustainableAlternative {
  current_practice: string;
  suggested_alternative: string;
  personal_benefit: string;
  community_benefit: string;
  emissions_saved_note: string;
}

export interface PersonalizedActionPlan {
  plan_id: string;
  city_name: string;
  current_aqi: number;
  aqi_category: string;
  summary_headline: string;
  direct_impact: DirectImpactEstimate;
  daily_routines: DailyRoutineSlot[];
  indoor_hacks: IndoorAirHack[];
  sustainable_alternatives: SustainableAlternative[];
  vulnerable_group_alerts: string[];
  medical_disclaimer: string;
  generated_at: string;
  ai_model_used: string;
}

export interface GroundedChatResponse {
  reply: string;
  suggested_followups: string[];
  safety_disclaimer_triggered: boolean;
  model_used: string;
}
