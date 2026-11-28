import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { RoutineTimeline } from "../components/plan/RoutineTimeline";
import { PersonalizedActionPlan } from "../types";
import { I18nProvider } from "../hooks/useI18n";

const mockPlan: PersonalizedActionPlan = {
  plan_id: "plan-1234",
  city_name: "New Delhi",
  current_aqi: 185,
  aqi_category: "Unhealthy",
  summary_headline: "Clean Air Shield for New Delhi",
  direct_impact: {
    baseline_inhaled_pm25_ug_day: 1420.5,
    optimized_inhaled_pm25_ug_day: 480.2,
    pm25_exposure_cut_pct: 66.2,
    pm25_intake_avoided_ug_day: 940.3,
    co2_emissions_saved_kg_week: 14.5,
    smog_precursor_avoided_g_week: 22.0,
    confidence_interval: "±12% variance",
    calculation_steps: [
      {
        step_title: "1. Mathematical Intake Step",
        formula_symbolic: "Dose = Sum(C_i * V_i * t_i)",
        variables_applied: "Ambient PM2.5 = 120.5",
        calculated_value: "1420.5 µg/day",
        scientific_citation: "EPA Exposure Handbook",
      },
    ],
    formula_methodology_note: "Calculated via EPA model.",
  },
  daily_routines: [
    {
      time_window: "06:30 - 08:30",
      activity_title: "Morning Routine",
      safety_status: "high_risk_avoid",
      action_guidance: "Keep exterior windows closed during early rush hour.",
      is_outdoor_recommended: false,
      scientific_rationale: "Thermal morning inversion traps heavy soot.",
    },
    {
      time_window: "13:00 - 15:00",
      activity_title: "Afternoon Errands",
      safety_status: "safe_window",
      action_guidance: "Best hour for quick errands outside.",
      is_outdoor_recommended: true,
      scientific_rationale: "Daytime mixing dilutes particulates.",
    },
    {
      time_window: "18:00 - 21:00",
      activity_title: "Evening Commute",
      safety_status: "moderate_risk",
      action_guidance: "Use an N95 mask along main roads.",
      is_outdoor_recommended: false,
      scientific_rationale: "Traffic particulates rise at dusk.",
    },
  ],
  indoor_hacks: [
    {
      title: "DIY Wet Towel Window Barrier",
      category: "Filtration & Sealing",
      budget_tier: "Free / DIY ($0)",
      instructions: "Place damp microfiber towels on sills.",
      materials_needed: ["2 towels"],
      expected_pm25_reduction_pct: 22,
      source_reference: "LBNL Indoor Studies",
    },
  ],
  sustainable_alternatives: [
    {
      current_practice: "Solo Car Commute",
      suggested_alternative: "Shift to Electric Metro",
      personal_benefit: "Cuts cabin soot exposure.",
      community_benefit: "Saves 14.5 kg CO2 weekly.",
      emissions_saved_note: "14.5 kg CO2/week saved",
    },
  ],
  vulnerable_group_alerts: ["Asthma Caution: Avoid early morning walks."],
  medical_disclaimer: "General health advice.",
  generated_at: "2026-11-21T12:00:00",
  ai_model_used: "claude-3-5-sonnet",
};

describe("RoutineTimeline & ImpactBadge Components", () => {
  it("renders headline, exposure reduction percentage, and emissions saved", () => {
    render(
      <I18nProvider>
        <RoutineTimeline plan={mockPlan} />
      </I18nProvider>
    );

    expect(screen.getByText("Clean Air Shield for New Delhi")).toBeInTheDocument();
    expect(screen.getByText("-66.2%")).toBeInTheDocument();
    expect(screen.getByText(/14\.5 kg CO₂/i)).toBeInTheDocument();
    expect(screen.getByText(/Morning Routine/i)).toBeInTheDocument();
    expect(screen.getByText(/Keep exterior windows closed/i)).toBeInTheDocument();
  });

  it("toggles the 'How we calculated this' formula expander", () => {
    render(
      <I18nProvider>
        <RoutineTimeline plan={mockPlan} />
      </I18nProvider>
    );

    const expandBtn = screen.getByRole("button", { name: /How We Calculated This/i });
    expect(screen.queryByText(/1\. Mathematical Intake Step/i)).not.toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(screen.getByText(/1\. Mathematical Intake Step/i)).toBeInTheDocument();
    expect(screen.getByText(/EPA Exposure Handbook/i)).toBeInTheDocument();
  });

  it("renders interactive Home Air Tips, Cleaner Swaps, and returns from MethodologyView", async () => {
    render(
      <I18nProvider>
        <RoutineTimeline plan={mockPlan} />
      </I18nProvider>
    );

    const tipBtn = screen.getByRole("button", { name: /DIY Wet Towel Window Barrier/i });
    expect(tipBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(tipBtn);
    expect(tipBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/1\/1 done today/i)).toBeInTheDocument();

    expect(screen.getByText(/Shift to Electric Metro/i)).toBeInTheDocument();

    // Open MethodologyView and return
    fireEvent.click(screen.getByRole("button", { name: /How We Calculated This/i }));
    expect(screen.getByText(/1\. Mathematical Intake Step/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Back to Your Plan/i }));
    expect(await screen.findByText("Clean Air Shield for New Delhi")).toBeInTheDocument();

    // Exercise mobile toggles for schedule & home tips
    fireEvent.click(screen.getByRole("button", { name: /Your Day/i }));
    fireEvent.click(screen.getByRole("button", { name: /Home Air Tips/i }));
  });
});
