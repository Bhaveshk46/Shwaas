import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const MOCK_AQI_RESPONSE = {
  latitude: 28.61,
  longitude: 77.23,
  city_name: "New Delhi",
  country: "India",
  timestamp: "2026-11-28T03:00:00",
  aqi_standard: "US EPA Standard (0-500 scale)",
  current_aqi: 185,
  category: "Unhealthy",
  pm25: 120.4,
  pm10: 175.0,
  dominant_pollutant: "PM2.5",
  data_source: "WAQI Government Ground Station",
  station_name: "Anand Vihar, Delhi",
  meta: {
    category: "Unhealthy",
    min_aqi: 151,
    max_aqi: 200,
    color_token: "aqi-unhealthy",
    icon_name: "Mask",
    health_headline: "Everyone may begin to experience health effects",
    general_guidance: "Avoid prolonged outdoor exertion.",
    vulnerable_guidance: "Wear a snug N95 mask outdoors.",
  },
  best_window_today: {
    start_time: "13:00",
    end_time: "15:00",
    expected_aqi: 140,
    recommendation: "Lowest forecasted outdoor particulate period over the next 24 hours.",
  },
  hourly_forecast: [
    { time: "2026-11-28T03:00", aqi: 185, pm25: 120.4, pm10: 175.0, is_safe_window: false },
    { time: "2026-11-28T13:00", aqi: 140, pm25: 52.0, pm10: 88.0, is_safe_window: true },
  ],
  daily_forecast: [
    { date: "2026-11-28", avg_aqi: 175, max_aqi: 210, dominant_category: "Unhealthy" },
  ],
  is_cached: false,
  is_fallback: false,
};

const MOCK_PLAN_RESPONSE = {
  plan_id: "e2e-plan-1",
  city_name: "New Delhi",
  current_aqi: 185,
  aqi_category: "Unhealthy",
  summary_headline: "Clean Air Strategy for New Delhi",
  direct_impact: {
    baseline_inhaled_pm25_ug_day: 1400.0,
    optimized_inhaled_pm25_ug_day: 520.0,
    pm25_exposure_cut_pct: 62.9,
    pm25_intake_avoided_ug_day: 880.0,
    co2_emissions_saved_kg_week: 9.4,
    smog_precursor_avoided_g_week: 18.0,
    confidence_interval: "±10%",
    calculation_steps: [
      {
        step_title: "1. Intake",
        formula_symbolic: "Dose = C * V * t",
        variables_applied: "PM2.5 = 120.4",
        calculated_value: "1400 µg/day",
        scientific_citation: "EPA Exposure Factors",
      },
    ],
    formula_methodology_note: "EPA & LBNL formulas.",
  },
  daily_routines: [
    {
      time_window: "13:00 - 15:00",
      activity_title: "Midday Errands",
      safety_status: "safe_window",
      action_guidance: "Keep trips short and wear a snug N95 mask.",
      is_outdoor_recommended: true,
      scientific_rationale: "Daytime mixing reduces ground-level dust.",
    },
  ],
  indoor_hacks: [
    {
      title: "Wet Towel Door Seal",
      category: "Sealing",
      budget_tier: "Free",
      instructions: "Place damp towel under entry doors.",
      materials_needed: ["Towel"],
      expected_pm25_reduction_pct: 22,
      source_reference: "LBNL",
    },
  ],
  sustainable_alternatives: [
    {
      current_practice: "Car commute",
      suggested_alternative: "Take Metro twice weekly",
      personal_benefit: "Cuts traffic soot exposure.",
      community_benefit: "Saves 9.4 kg CO2/week.",
      emissions_saved_note: "9.4 kg CO2/week saved",
    },
  ],
  vulnerable_group_alerts: ["Keep children indoors during morning smog."],
  medical_disclaimer: "General daily guidance only.",
  generated_at: "2026-11-28T03:00:00",
  ai_model_used: "mocked-e2e",
};

test.describe("Shwaas Critical Flows & Accessibility", () => {
  test("1. Loads live AQI, predictive search, generates plan, and passes axe a11y", async ({
    page,
  }) => {
    await page.route("**/api/aqi**", async (route) => {
      await route.fulfill({ json: MOCK_AQI_RESPONSE });
    });
    await page.route("**/api/geocode**", async (route) => {
      await route.fulfill({
        json: [
          { name: "Delhi", country: "India", admin1: "Delhi", latitude: 28.65, longitude: 77.23 },
        ],
      });
    });
    await page.route("**/api/plan**", async (route) => {
      await route.fulfill({ json: MOCK_PLAN_RESPONSE });
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Breathe Easier Today/i })).toBeVisible();
    await expect(page.getByLabel("Current AQI is 185")).toBeVisible();

    // Run axe accessibility check on Air Now view (fail on serious/critical)
    const a11yHome = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const seriousOrCritical = a11yHome.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(seriousOrCritical, JSON.stringify(seriousOrCritical, null, 2)).toEqual([]);

    // Predictive city search listbox
    const searchInput = page.getByRole("combobox", { name: /Search city for air quality data/i });
    await searchInput.fill("Del");
    await expect(page.getByRole("listbox")).toBeVisible();
    await expect(page.getByRole("option", { name: /Delhi/i })).toBeVisible();

    // Navigate to Your Home profile form and generate plan
    await page.getByRole("button", { name: "Your Home", exact: true }).click();
    const generateBtn = page.getByRole("button", { name: /Update My Clean Air Plan/i });
    await expect(generateBtn).toBeVisible();
    await generateBtn.click();

    await expect(page.getByText(/Clean Air Strategy for New Delhi/i)).toBeVisible({
      timeout: 10000,
    });
  });

  test("2. Shows graceful retry state on API 503 failure", async ({ page }) => {
    await page.route("**/api/aqi**", async (route) => {
      await route.fulfill({
        status: 503,
        json: { detail: "Live air quality data is temporarily unavailable." },
      });
    });

    await page.goto("/");
    await expect(page.getByText(/Waiting for live air quality data/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByRole("button", { name: /Retry Live Air Data/i })).toBeVisible();
  });
});
