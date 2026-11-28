"use client";

import React, { useState } from "react";
import { Siren, X } from "lucide-react";
import { useI18n } from "../../hooks/useI18n";

interface DisclaimerAlertProps {
  currentAqi: number;
  category: string;
}

export function DisclaimerAlert({ currentAqi, category }: DisclaimerAlertProps) {
  const { t } = useI18n();
  const [dismissed, setDismissed] = useState(false);
  const isSevere = currentAqi >= 201;

  if (!isSevere || dismissed) {
    return null;
  }

  return (
    <aside aria-label="Air quality alert" className="mb-4">
      <div
        role="alert"
        aria-live="polite"
        className="glass-subtile flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-red-500/25 text-xs sm:text-sm text-[var(--text-primary)]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Siren className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" aria-hidden="true" />
          <p className="leading-snug truncate sm:whitespace-normal">
            <strong className="text-red-700 dark:text-red-300 mr-1.5">
              AQI {currentAqi} ({category}):
            </strong>
            <span className="text-[var(--text-secondary)]">{t("disclaimer_severe")}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss alert"
          className="min-h-[44px] min-w-[44px] p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] shrink-0 transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
