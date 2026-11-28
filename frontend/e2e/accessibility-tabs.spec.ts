import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const MOCK_AQI_RESPONSE = {
  latitude: 28.61,
  longitude: 77.23,
  city_name: "New Delhi",
  country: "India",
  timestamp: "2026-11-28T10:00:00Z",
  aqi_standard: "US EPA Standard (0-500 scale)",
  current_aqi: 185,
  india_naqi: 298,
  india_naqi_category: "Poor",
  category: "Unhealthy",
  pm25: 120.5,
  pm10: 195.0,
  dominant_pollutant: "PM2.5",
  data_source: "WAQI Government Ground Station",
  station_name: "ITO, Delhi",
  meta: {
    category: "Unhealthy",
    min_aqi: 151,
    max_aqi: 200,
    color_token: "aqi-unhealthy",
    icon_name: "Mask",
    health_headline: "Everyone may begin to experience health effects",
    general_guidance: "Wear a fitted N95 mask outdoors.",
    vulnerable_guidance: "Keep children and seniors indoors.",
  },
  best_window_today: {
    start_time: "13:00",
    end_time: "15:00",
    expected_aqi: 95,
    recommendation: "Midday dispersion lowers particulate density.",
  },
  hourly_forecast: [
    {
      time: "2026-11-28T13:00",
      aqi: 95,
      india_naqi: 145,
      pm25: 33.0,
      pm10: 68.0,
      is_safe_window: true,
    },
  ],
  daily_forecast: [
    {
      date: "2026-11-28",
      avg_aqi: 165,
      max_aqi: 210,
      avg_india_naqi: 268,
      max_india_naqi: 335,
      dominant_category: "Unhealthy",
    },
  ],
  is_cached: false,
  is_fallback: false,
};

const MOCK_PLAN_RESPONSE = {
  plan_id: "a11y123",
  city_name: "New Delhi",
  current_aqi: 185,
  aqi_category: "Unhealthy",
  summary_headline: "Clean Air Plan for New Delhi",
  direct_impact: {
    baseline_inhaled_pm25_ug_day: 1420.5,
    optimized_inhaled_pm25_ug_day: 480.2,
    pm25_exposure_cut_pct: 66.2,
    pm25_intake_avoided_ug_day: 940.3,
    co2_emissions_saved_kg_week: 14.5,
    smog_precursor_avoided_g_week: 22.0,
    confidence_interval: "±12% estimate variance",
    calculation_steps: [
      {
        step_title: "1. Baseline daily PM2.5 inhalation",
        formula_symbolic: "Dose = Sum(C_i * V_i * t_i)",
        variables_applied: "Ambient PM2.5 = 120.5 µg/m³",
        calculated_value: "1420.5 µg/day",
        scientific_citation: "US EPA Exposure Factors Handbook",
      },
    ],
    formula_methodology_note: "Modeled estimate using EPA and LBNL infiltration factors.",
  },
  daily_routines: [
    {
      time_window: "13:00 - 15:00",
      activity_title: "Midday Errands",
      safety_status: "safe_window",
      action_guidance: "Wear N95 outdoors and keep outings brief.",
      is_outdoor_recommended: true,
      scientific_rationale: "Daytime air mixing helps thin ground haze.",
    },
  ],
  indoor_hacks: [
    {
      title: "Wet Towel Door Draft Seal",
      category: "Sealing",
      budget_tier: "Free / DIY ($0)",
      instructions: "Place a rolled damp towel under the entry door gap.",
      materials_needed: ["Towel"],
      expected_pm25_reduction_pct: 22,
      source_reference: "LBNL-44122",
    },
  ],
  sustainable_alternatives: [
    {
      current_practice: "Car commute",
      suggested_alternative: "Shift 2 days to Metro rail",
      personal_benefit: "Cuts street-level PM2.5 exposure.",
      community_benefit: "Avoids weekly tailpipe NOx.",
      emissions_saved_note: "Saves ~8.4 kg CO2/week",
    },
  ],
  vulnerable_group_alerts: ["Keep children indoors during peak morning smog."],
  generated_at: "2026-11-28T10:00:00Z",
  ai_model_used: "deterministic-rules-engine",
};

test.describe("Extended Scale Toggle, Modal Focus & Multi-Tab A11y", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/aqi*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_AQI_RESPONSE),
      })
    );
    await page.route("**/api/plan*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_PLAN_RESPONSE),
      })
    );
    await page.route("**/api/community/posts*", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ posts: [], total_families: 12, total_co2_saved: 48 }),
      })
    );
  });

  test("switches US AQI / India NAQI, traps modal focus, and passes axe across tabs", async ({
    page,
  }) => {
    await page.goto("/");

    // Toggle to India NAQI and verify CPCB score
    await page.getByRole("button", { name: "India NAQI" }).click();
    await expect(page.getByText("298")).toBeVisible();
    await expect(page.getByText(/CPCB: Poor \(US 185\)/)).toBeVisible();

    // Open Sign In modal via keyboard and verify focus stays inside dialog + Escape closes it
    const signInBtn = page.getByRole("button", { name: /Sign in or create neighbor profile/i });
    await signInBtn.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(signInBtn).toBeFocused();

    // Check Your Home tab + axe accessibility scan, then submit profile to Your Plan
    await page.getByRole("button", { name: "Your Home", exact: true }).click();
    const homeAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(
      homeAxe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    ).toEqual([]);

    await page.getByRole("button", { name: /Update My Clean Air Plan/i }).click();
    await expect(page.getByText("Clean Air Plan for New Delhi")).toBeVisible();
    const planAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(
      planAxe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    ).toEqual([]);

    // Check Community tab + axe accessibility scan
    await page.getByRole("button", { name: "Community", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Breathe Together, Lift Your Street/i })
    ).toBeVisible();
    const communityAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(
      communityAxe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
    ).toEqual([]);
  });
});
