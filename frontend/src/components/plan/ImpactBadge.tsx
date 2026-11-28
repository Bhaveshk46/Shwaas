"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { CALM_EASE } from "../../lib/motion";
import { ArrowRight, FileText } from "lucide-react";
import { DirectImpactEstimate } from "../../types";
import { useI18n } from "../../hooks/useI18n";

interface ImpactBadgeProps {
  impact: DirectImpactEstimate;
  onOpenMethodology?: () => void;
}

export function ImpactBadge({ impact, onOpenMethodology }: ImpactBadgeProps) {
  const { t } = useI18n();
  const [inlineFallbackOpen, setInlineFallbackOpen] = useState(false);

  const pct = Math.min(Math.max(impact.pm25_exposure_cut_pct, 0), 100);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const baseline = Math.max(impact.baseline_inhaled_pm25_ug_day, 1);
  const optimizedPct = Math.min(
    Math.max(Math.round((impact.optimized_inhaled_pm25_ug_day / baseline) * 100), 8),
    100
  );

  const handleOpen = () => {
    if (onOpenMethodology) {
      onOpenMethodology();
    } else {
      setInlineFallbackOpen((prev) => !prev);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 h-full">
      <div className="space-y-5">
        <span className="text-xs font-semibold text-[var(--brand-link)] block">
          {t("impact_heading")}
        </span>

        {/* Radial Exposure Ring + Key Numbers */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-5">
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                className="text-slate-300/45 dark:text-slate-700/50"
              />
              <motion.circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.7, ease: CALM_EASE }}
                className="text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-black tabular-nums text-[var(--text-primary)]">
                -{impact.pm25_exposure_cut_pct}%
              </span>
              <span className="text-xs font-medium text-[var(--text-muted)]">dust cut</span>
            </div>
          </div>

          <div className="space-y-3 min-w-0">
            <div>
              <span className="text-xs text-[var(--text-muted)] block">Kept out of lungs</span>
              <span className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                {impact.pm25_intake_avoided_ug_day} µg/day
              </span>
            </div>
            <div>
              <span className="text-xs text-[var(--text-muted)] block">Emissions saved</span>
              <span className="text-lg font-extrabold tabular-nums text-emerald-800 dark:text-emerald-300">
                {impact.co2_emissions_saved_kg_week} kg CO₂/wk
              </span>
            </div>
          </div>
        </div>

        {/* Meaningful Before -> After Bars */}
        <div className="space-y-2.5 pt-4 border-t border-[var(--border-color)]">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-[var(--text-muted)]">Without plan</span>
              <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                {impact.baseline_inhaled_pm25_ug_day} µg/day
              </span>
            </div>
            <div className="h-2 w-full rounded-full glass-subtile overflow-hidden">
              <div className="h-full w-full rounded-full bg-slate-400/50 dark:bg-slate-500/40" />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold text-[var(--brand-link)]">With Shwaas plan</span>
              <span className="tabular-nums font-bold text-[var(--brand-link)]">
                {impact.optimized_inhaled_pm25_ug_day} µg/day
              </span>
            </div>
            <div className="h-2 w-full rounded-full glass-subtile overflow-hidden">
              <motion.div
                initial={{ width: "100%" }}
                animate={{ width: `${optimizedPct}%` }}
                transition={{ duration: 0.55, ease: CALM_EASE }}
                className="h-full rounded-full bg-[var(--brand-blue-600)] dark:bg-[var(--brand-sky-400)]"
              />
            </div>
          </div>
        </div>

        {/* Extra Meaningful Detail Strip */}
        <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
          <div className="p-2.5 rounded-xl glass-subtile">
            <span className="text-[var(--text-muted)] block">Tailpipe soot cut</span>
            <span className="font-bold text-[var(--text-primary)] tabular-nums">
              {impact.smog_precursor_avoided_g_week} g/wk
            </span>
          </div>
          <div className="p-2.5 rounded-xl glass-subtile">
            <span className="text-[var(--text-muted)] block">Model accuracy</span>
            <span className="font-bold text-[var(--text-primary)]">±12% estimate</span>
          </div>
        </div>
      </div>

      {/* Navigate to Dedicated Methodology Tab */}
      <div className="pt-3 border-t border-[var(--border-color)]">
        <button
          type="button"
          onClick={handleOpen}
          className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-xl glass-subtile text-xs font-bold text-[var(--brand-link)] hover:bg-white/60 dark:hover:bg-white/15 transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>{t("how_calculated_btn")}</span>
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>

        {!onOpenMethodology && inlineFallbackOpen && (
          <div className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
            {impact.calculation_steps.map((step, idx) => (
              <div key={idx} className="p-2.5 rounded-lg glass-subtile">
                <span className="font-bold text-[var(--text-primary)] block">
                  {step.step_title}
                </span>
                <span>{step.scientific_citation}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
