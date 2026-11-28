"use client";
import React, { useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, ChevronDown, ChevronUp } from "lucide-react";
import { DailyRoutineSlot } from "../../types";
import { useI18n } from "../../hooks/useI18n";

interface DailyScheduleListProps {
  routines: DailyRoutineSlot[];
}

function formatTimeRange(raw: string): string {
  const match = raw.match(/\(([^)]+)\)/);
  if (match && match[1]) {
    return match[1].replace("-", "–");
  }
  return raw.replace("-", "–");
}

function getSafetyBadge(status: DailyRoutineSlot["safety_status"]) {
  switch (status) {
    case "safe_window":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-link)] shrink-0">
          <CheckCircle2
            className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
            aria-hidden="true"
          />
          <span>Safe window</span>
        </span>
      );
    case "moderate_risk":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] dark:text-[#FDB74F] shrink-0">
          <AlertTriangle className="w-4 h-4 text-[#FD8B02]" aria-hidden="true" />
          <span>Use caution</span>
        </span>
      );
    case "high_risk_avoid":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 shrink-0">
          <XCircle className="w-4 h-4" aria-hidden="true" />
          <span>Stay indoors</span>
        </span>
      );
  }
}

export function DailyScheduleList({ routines }: DailyScheduleListProps) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(true);

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-6 h-full flex flex-col justify-between">
      <div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="md:hidden w-full flex items-center justify-between gap-2 text-left"
        >
          <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
            {t("routines_tab")}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-link)]">
            <span>{routines.length} slots</span>
            {mobileOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        <h3 className="hidden md:block text-lg font-bold tracking-tight text-[var(--text-primary)] mb-4">
          {t("routines_tab")}
        </h3>

        <div
          className={`${mobileOpen ? "block mt-3 md:mt-0" : "hidden md:block"} divide-y divide-[var(--border-color)]`}
        >
          {routines.map((slot, idx) => (
            <div key={idx} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-xs font-bold tabular-nums text-[var(--brand-link)]">
                    {formatTimeRange(slot.time_window)}
                  </span>
                  <h4 className="text-[15px] font-bold text-[var(--text-primary)]">
                    {slot.activity_title}
                  </h4>
                </div>
                {getSafetyBadge(slot.safety_status)}
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {slot.action_guidance}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
