import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { LifestyleForm } from "../components/profile/LifestyleForm";
import { LifestyleProfile } from "../types";
import { I18nProvider } from "../hooks/useI18n";

const mockProfile: LifestyleProfile = {
  city_name: "New Delhi",
  household_members: ["healthy_adults"],
  health_sensitivities: ["none"],
  commute_mode: "public_transit",
  daily_commute_km: 10,
  home_type: "apartment_low",
  ventilation: "moderately_drafty",
  purifier_owned: false,
  cooking_fuel: "lpg_piped_gas",
  outdoor_work_hours: 1,
  budget_tier: "low_budget",
};

describe("LifestyleForm Component", () => {
  it("renders profile inputs and toggles demographic options", () => {
    render(
      <I18nProvider>
        <LifestyleForm initialProfile={mockProfile} onProfileSubmit={vi.fn()} loading={false} />
      </I18nProvider>
    );

    expect(screen.getByText("Tell Us About Your Home & Day")).toBeInTheDocument();

    // Toggle Kids
    const childrenBtn = screen.getByRole("button", { name: /Kids \(under 12\)/i });
    expect(childrenBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(childrenBtn);
    expect(childrenBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("submits modified profile data correctly", () => {
    const handleSubmit = vi.fn();
    render(
      <I18nProvider>
        <LifestyleForm
          initialProfile={mockProfile}
          onProfileSubmit={handleSubmit}
          loading={false}
        />
      </I18nProvider>
    );

    const submitBtn = screen.getByRole("button", { name: /Update My Clean Air Plan/i });
    fireEvent.click(submitBtn);

    expect(handleSubmit).toHaveBeenCalled();
  });

  it("supports quick presets, sensitivity toggles, and all form inputs", () => {
    const handleSubmit = vi.fn();
    render(
      <I18nProvider>
        <LifestyleForm
          initialProfile={mockProfile}
          onProfileSubmit={handleSubmit}
          loading={false}
        />
      </I18nProvider>
    );

    // Apply 1-click preset
    fireEvent.click(screen.getByRole("button", { name: "Scooter Commuter" }));
    expect(handleSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ commute_mode: "two_wheeler", daily_commute_km: 18 })
    );

    // Toggle health sensitivities
    const asthmaBtn = screen.getByRole("button", { name: "Asthma" });
    fireEvent.click(asthmaBtn);
    expect(asthmaBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "No Specific Issues" }));

    // Update selects, sliders, and checkbox
    fireEvent.change(screen.getByLabelText(/How do you travel most days/i), {
      target: { value: "car_ev" },
    });
    fireEvent.change(screen.getByLabelText(/Daily commute distance/i), {
      target: { value: "25" },
    });
    fireEvent.change(screen.getByLabelText(/What kind of home/i), {
      target: { value: "independent_house" },
    });
    fireEvent.change(screen.getByLabelText(/How tight are your windows/i), {
      target: { value: "well_sealed" },
    });
    fireEvent.click(screen.getByLabelText(/Do you own an air purifier/i));
    fireEvent.change(screen.getByLabelText(/What do you cook with/i), {
      target: { value: "electric_induction" },
    });
    fireEvent.change(screen.getByLabelText(/Daily outdoor work hours/i), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText(/What fits your budget/i), {
      target: { value: "moderate_premium" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Update My Clean Air Plan/i }));
    expect(handleSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        commute_mode: "car_ev",
        daily_commute_km: 25,
        home_type: "independent_house",
        ventilation: "well_sealed",
        purifier_owned: true,
        cooking_fuel: "electric_induction",
        outdoor_work_hours: 3,
        budget_tier: "moderate_premium",
      })
    );
  });
});
