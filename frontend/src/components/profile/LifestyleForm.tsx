"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { calmSectionTransition } from "../../lib/motion";
import {
  Users,
  HeartPulse,
  Bike,
  Home,
  Wind,
  Flame,
  Briefcase,
  DollarSign,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  LifestyleProfile,
  CommuteMode,
  HomeVentilation,
  HomeType,
  CookingFuel,
  BudgetTier,
  HouseholdMemberType,
  HealthSensitivity,
} from "../../types";
import { useI18n } from "../../hooks/useI18n";

interface LifestyleFormProps {
  initialProfile: LifestyleProfile;
  onProfileSubmit: (profile: LifestyleProfile) => void;
  loading: boolean;
}

const QUICK_PERSONAS: { label: string; patch: Partial<LifestyleProfile> }[] = [
  {
    label: "Family with Kids",
    patch: {
      household_members: ["children", "healthy_adults"],
      health_sensitivities: ["none"],
      commute_mode: "public_transit",
      daily_commute_km: 10,
      home_type: "apartment_low",
      ventilation: "moderately_drafty",
      purifier_owned: false,
      cooking_fuel: "lpg_piped_gas",
      outdoor_work_hours: 1,
      budget_tier: "low_budget",
    },
  },
  {
    label: "Scooter Commuter",
    patch: {
      household_members: ["healthy_adults"],
      health_sensitivities: ["allergies"],
      commute_mode: "two_wheeler",
      daily_commute_km: 18,
      home_type: "apartment_low",
      ventilation: "moderately_drafty",
      purifier_owned: false,
      cooking_fuel: "lpg_piped_gas",
      outdoor_work_hours: 1.5,
      budget_tier: "low_budget",
    },
  },
  {
    label: "Senior at Home",
    patch: {
      household_members: ["elderly"],
      health_sensitivities: ["asthma"],
      commute_mode: "work_from_home",
      daily_commute_km: 0,
      home_type: "independent_house",
      ventilation: "open_ventilated",
      purifier_owned: false,
      cooking_fuel: "electric_induction",
      outdoor_work_hours: 0.5,
      budget_tier: "free_diy",
    },
  },
  {
    label: "Outdoor Worker",
    patch: {
      household_members: ["healthy_adults"],
      health_sensitivities: ["none"],
      commute_mode: "walk_bicycle",
      daily_commute_km: 6,
      home_type: "slum_unsealed",
      ventilation: "open_ventilated",
      purifier_owned: false,
      cooking_fuel: "biomass_wood_coal",
      outdoor_work_hours: 8,
      budget_tier: "free_diy",
    },
  },
];

function findMatchingPreset(p: LifestyleProfile): string {
  const match = QUICK_PERSONAS.find(({ patch }) => {
    const sameList = (a: string[], b?: string[]) =>
      !b || (a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]));
    return (
      sameList(p.household_members, patch.household_members) &&
      sameList(p.health_sensitivities, patch.health_sensitivities) &&
      p.commute_mode === patch.commute_mode &&
      p.daily_commute_km === patch.daily_commute_km &&
      p.home_type === patch.home_type &&
      p.ventilation === patch.ventilation &&
      p.cooking_fuel === patch.cooking_fuel &&
      p.budget_tier === patch.budget_tier
    );
  });
  return match?.label ?? "";
}

export function LifestyleForm({ initialProfile, onProfileSubmit, loading }: LifestyleFormProps) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<LifestyleProfile>(initialProfile);
  const [activePersona, setActivePersona] = useState<string>(() =>
    findMatchingPreset(initialProfile)
  );
  const [mobileCustomizeOpen, setMobileCustomizeOpen] = useState(false);

  const applyPersona = (label: string, patch: Partial<LifestyleProfile>) => {
    const next: LifestyleProfile = {
      ...profile,
      ...patch,
      household_members: [...(patch.household_members ?? profile.household_members)],
      health_sensitivities: [...(patch.health_sensitivities ?? ["none"])],
    };
    setActivePersona(label);
    setProfile(next);
    onProfileSubmit(next);
  };

  const toggleHouseholdMember = (mem: HouseholdMemberType) => {
    setActivePersona("");
    setProfile((prev) => {
      const exists = prev.household_members.includes(mem);
      const updated = exists
        ? prev.household_members.filter((m) => m !== mem)
        : [...prev.household_members, mem];
      return { ...prev, household_members: updated.length ? updated : ["healthy_adults"] };
    });
  };

  const toggleSensitivity = (sen: HealthSensitivity) => {
    setActivePersona("");
    setProfile((prev) => {
      if (sen === "none") {
        return { ...prev, health_sensitivities: ["none"] };
      }
      const filtered = prev.health_sensitivities.filter((s) => s !== "none");
      const exists = filtered.includes(sen);
      const updated = exists ? filtered.filter((s) => s !== sen) : [...filtered, sen];
      return { ...prev, health_sensitivities: updated.length ? updated : ["none"] };
    });
  };

  const updateField = <K extends keyof LifestyleProfile>(key: K, value: LifestyleProfile[K]) => {
    setActivePersona("");
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onProfileSubmit(profile);
  };

  return (
    <motion.form
      id="profile-section"
      {...calmSectionTransition}
      onSubmit={handleSubmit}
      aria-labelledby="profile-heading"
      aria-busy={loading}
      className="glass-card rounded-2xl p-5 sm:p-6"
    >
      <div className="mb-5">
        <h2
          id="profile-heading"
          className="text-xl font-bold tracking-tight text-[var(--text-primary)]"
        >
          {t("profile_heading")}
        </h2>
        <p className="text-sm text-[var(--text-secondary)] mt-1">{t("profile_subheading")}</p>
      </div>

      {/* Quick 1-Click Presets for Any User */}
      <div className="mb-6 pb-5 border-b border-[var(--border-color)]">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-2.5">
          Quick Presets (1-Click Switch)
        </span>
        <div className="flex flex-wrap gap-2">
          {QUICK_PERSONAS.map((preset) => {
            const isSelected = activePersona === preset.label;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPersona(preset.label, preset.patch)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  isSelected
                    ? "bg-[var(--brand-blue-600)] text-white border-[var(--brand-blue-600)]"
                    : "glass-subtile text-[var(--text-primary)] border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile-only dropdown toggle so presets stay immediately above the fold */}
      <button
        type="button"
        onClick={() => setMobileCustomizeOpen((prev) => !prev)}
        aria-expanded={mobileCustomizeOpen}
        className="md:hidden w-full mb-4 px-3.5 py-2.5 rounded-xl glass-subtile border border-[var(--border-color)] flex items-center justify-between text-xs font-semibold text-[var(--brand-link)]"
      >
        <span>Customize household, travel &amp; budget details</span>
        {mobileCustomizeOpen ? (
          <ChevronUp className="w-4 h-4" />
        ) : (
          <ChevronDown className="w-4 h-4" />
        )}
      </button>

      <div
        className={`${mobileCustomizeOpen ? "grid" : "hidden md:grid"} grid-cols-1 md:grid-cols-2 gap-6`}
      >
        {/* 1. Household Members */}
        <div>
          <p
            id="household-group-label"
            className="text-sm font-semibold text-[var(--text-primary)] mb-2 flex items-center gap-2"
          >
            <Users
              className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
              aria-hidden="true"
            />
            <span>{t("household_label")}</span>
          </p>
          <div
            role="group"
            aria-labelledby="household-group-label"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                ["children", "Kids (under 12)"],
                ["elderly", "Seniors (65+)"],
                ["pregnant", "Expecting Mom"],
                ["pets", "Pets"],
                ["healthy_adults", "Adults"],
              ] as [HouseholdMemberType, string][]
            ).map(([val, label]) => {
              const active = profile.household_members.includes(val);
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => toggleHouseholdMember(val)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    active
                      ? "bg-[var(--brand-blue-600)] text-white border-[var(--brand-blue-600)]"
                      : "glass-subtile text-[var(--text-secondary)] border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15"
                  }`}
                  aria-pressed={active}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Health Sensitivities */}
        <div>
          <p
            id="sensitivities-group-label"
            className="text-sm font-semibold text-[var(--text-primary)] mb-2 flex items-center gap-2"
          >
            <HeartPulse className="w-4 h-4 text-rose-500" aria-hidden="true" />
            <span>{t("sensitivities_label")}</span>
          </p>
          <div
            role="group"
            aria-labelledby="sensitivities-group-label"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                ["asthma", "Asthma"],
                ["allergies", "Allergies / Sinus"],
                ["cardiovascular", "Heart Condition"],
                ["copd", "Breathing / Lung Issues"],
                ["none", "No Specific Issues"],
              ] as [HealthSensitivity, string][]
            ).map(([val, label]) => {
              const active = profile.health_sensitivities.includes(val);
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => toggleSensitivity(val)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    active
                      ? "bg-[#9A3412] text-white border-[#9A3412] dark:bg-[#FEA32A]/25 dark:text-[#FDE68A] dark:border-[#FEA32A]/50"
                      : "glass-subtile text-[var(--text-secondary)] border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15"
                  }`}
                  aria-pressed={active}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Commute Mode & Distance */}
        <div className="space-y-3">
          <label
            htmlFor="commute-select"
            className="block text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2"
          >
            <Bike
              className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
              aria-hidden="true"
            />
            <span>{t("commute_label")}</span>
          </label>
          <select
            id="commute-select"
            suppressHydrationWarning
            value={profile.commute_mode}
            onChange={(e) => updateField("commute_mode", e.target.value as CommuteMode)}
            className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-color)] glass-subtile text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--brand-sky-400)]"
          >
            <option value="public_transit">Metro / Bus / Train</option>
            <option value="two_wheeler">Scooter / Motorcycle</option>
            <option value="walk_bicycle">Walking / Bicycle</option>
            <option value="car_ice">Petrol / Diesel Car</option>
            <option value="car_ev">Electric Car (EV)</option>
            <option value="work_from_home">Stay / Work From Home</option>
          </select>

          <div className="flex items-center justify-between">
            <label htmlFor="distance-slider" className="text-xs text-[var(--text-secondary)]">
              {t("distance_label")}: <strong>{profile.daily_commute_km} km</strong>
            </label>
          </div>
          <input
            id="distance-slider"
            suppressHydrationWarning
            type="range"
            min="0"
            max="60"
            step="1"
            value={profile.daily_commute_km}
            onChange={(e) => updateField("daily_commute_km", parseFloat(e.target.value))}
            className="w-full accent-[var(--brand-blue-600)]"
            aria-label="Daily commute distance in kilometers"
          />
        </div>

        {/* 4. Home Construction & Windows */}
        <div className="space-y-3">
          <label
            htmlFor="home-select"
            className="block text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2"
          >
            <Home
              className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
              aria-hidden="true"
            />
            <span>{t("home_type_label")}</span>
          </label>
          <select
            id="home-select"
            suppressHydrationWarning
            value={profile.home_type}
            onChange={(e) => updateField("home_type", e.target.value as HomeType)}
            className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-color)] glass-subtile text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--brand-sky-400)]"
          >
            <option value="apartment_high">Upper Floor Flat (4th floor or higher)</option>
            <option value="apartment_low">Lower Floor Flat (Ground to 3rd floor)</option>
            <option value="independent_house">Independent House / Ground Home</option>
            <option value="slum_unsealed">Open / Basic Housing</option>
          </select>

          <label
            htmlFor="ventilation-select"
            className="block text-sm font-semibold text-[var(--text-primary)]"
          >
            {t("ventilation_label")}
          </label>
          <select
            id="ventilation-select"
            suppressHydrationWarning
            value={profile.ventilation}
            onChange={(e) => updateField("ventilation", e.target.value as HomeVentilation)}
            className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-color)] glass-subtile text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--brand-sky-400)]"
          >
            <option value="moderately_drafty">Normal windows (some small air gaps)</option>
            <option value="well_sealed">Tightly sealed (modern windows, minimal drafts)</option>
            <option value="open_ventilated">Very airy / drafty (large gaps or open vents)</option>
          </select>
        </div>

        {/* 5. Air Purifier & Cooking Fuel */}
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3.5 rounded-xl glass-subtile">
            <div className="flex items-center gap-2.5">
              <Wind
                className="w-5 h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
                aria-hidden="true"
              />
              <div>
                <span className="text-sm font-semibold block text-[var(--text-primary)]">
                  {t("purifier_label")}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  Check if you already own one
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              suppressHydrationWarning
              checked={profile.purifier_owned}
              onChange={(e) => updateField("purifier_owned", e.target.checked)}
              className="w-5 h-5 accent-[var(--brand-blue-600)] rounded cursor-pointer"
              aria-label="Do you own an air purifier"
            />
          </div>

          <div>
            <label
              htmlFor="fuel-select"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-2"
            >
              <Flame className="w-4 h-4 text-orange-500" aria-hidden="true" />
              <span>{t("cooking_label")}</span>
            </label>
            <select
              id="fuel-select"
              suppressHydrationWarning
              value={profile.cooking_fuel}
              onChange={(e) => updateField("cooking_fuel", e.target.value as CookingFuel)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-color)] glass-subtile text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--brand-sky-400)]"
            >
              <option value="lpg_piped_gas">Gas Cylinder / Piped Gas (LPG/PNG)</option>
              <option value="electric_induction">Electric / Induction Stove</option>
              <option value="biomass_wood_coal">Wood / Coal / Biomass</option>
              <option value="kerosene">Kerosene Stove</option>
            </select>
          </div>
        </div>

        {/* 6. Outdoor Work & Budget */}
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="outdoor-hours"
                className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2"
              >
                <Briefcase
                  className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
                  aria-hidden="true"
                />
                <span>{t("outdoor_work_label")}</span>
              </label>
              <span className="text-xs font-bold text-[var(--brand-link)]">
                {profile.outdoor_work_hours} hrs/day
              </span>
            </div>
            <input
              id="outdoor-hours"
              suppressHydrationWarning
              type="range"
              min="0"
              max="10"
              step="0.5"
              value={profile.outdoor_work_hours}
              onChange={(e) => updateField("outdoor_work_hours", parseFloat(e.target.value))}
              className="w-full accent-[var(--brand-blue-600)]"
              aria-label="Daily outdoor work hours"
            />
          </div>

          <div>
            <label
              htmlFor="budget-select"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-2"
            >
              <DollarSign
                className="w-4 h-4 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>{t("budget_label")}</span>
            </label>
            <select
              id="budget-select"
              suppressHydrationWarning
              value={profile.budget_tier}
              onChange={(e) => updateField("budget_tier", e.target.value as BudgetTier)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[var(--border-color)] glass-subtile text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--brand-sky-400)]"
            >
              <option value="free_diy">$0 — Free home habits &amp; window timing</option>
              <option value="low_budget">Low cost — N95 masks &amp; simple DIY filter</option>
              <option value="moderate_premium">Full setup — HEPA air purifier &amp; seals</option>
            </select>
          </div>
        </div>
      </div>

      {/* Submit Button */}
      <div className="mt-8 pt-5 border-t border-[var(--border-color)] flex justify-end">
        <motion.button
          type="submit"
          disabled={loading}
          whileTap={{ scale: 0.98 }}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white font-semibold text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--brand-sky-400)]"
        >
          <span>{loading ? "Updating Your Plan..." : t("btn_generate_plan")}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </motion.button>
      </div>
    </motion.form>
  );
}
