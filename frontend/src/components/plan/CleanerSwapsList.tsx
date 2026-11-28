"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SustainableAlternative } from "../../types";
import { useI18n } from "../../hooks/useI18n";

interface CleanerSwapsListProps {
  alternatives: SustainableAlternative[];
}

export function CleanerSwapsList({ alternatives }: CleanerSwapsListProps) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-6 h-full">
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        className="md:hidden w-full flex items-center justify-between gap-2 text-left"
      >
        <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
          {t("sustainable_tab")}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-link)]">
          <span>{alternatives.length} swaps</span>
          {mobileOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      <h3 className="hidden md:block text-lg font-bold tracking-tight text-[var(--text-primary)] mb-4">
        {t("sustainable_tab")}
      </h3>

      <div
        className={`${mobileOpen ? "block mt-3 md:mt-0" : "hidden md:block"} divide-y divide-[var(--border-color)]`}
      >
        {alternatives.map((alt, idx) => (
          <div key={idx} className="py-4 first:pt-0 last:pb-0 space-y-2">
            <span className="text-xs font-medium text-[var(--text-muted)] block">
              Current habit: {alt.current_practice}
            </span>

            <p className="text-[15px] font-bold text-[var(--text-primary)] leading-snug">
              {alt.suggested_alternative}
            </p>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {alt.personal_benefit}
            </p>

            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 leading-relaxed pt-0.5">
              Impact: {alt.emissions_saved_note}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
