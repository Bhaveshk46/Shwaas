"use client";

import React, { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { IndoorAirHack } from "../../types";
import { useI18n } from "../../hooks/useI18n";

interface HomeTipsListProps {
  hacks: IndoorAirHack[];
}

export function HomeTipsList({ hacks }: HomeTipsListProps) {
  const { t } = useI18n();
  const [doneIndices, setDoneIndices] = useState<number[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleDone = (idx: number) => {
    setDoneIndices((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-6 h-full">
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        className="md:hidden w-full flex items-center justify-between gap-2 text-left"
      >
        <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
          {t("hacks_tab")}
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-link)]">
          <span>
            {doneIndices.length}/{hacks.length} done
          </span>
          {mobileOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      <div className="hidden md:flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
          {t("hacks_tab")}
        </h3>
        <span className="text-xs font-medium text-[var(--text-muted)]">
          {doneIndices.length}/{hacks.length} done today
        </span>
      </div>

      <div
        className={`${mobileOpen ? "block mt-3 md:mt-0" : "hidden md:block"} divide-y divide-[var(--border-color)]`}
      >
        {hacks.map((hack, idx) => {
          const isDone = doneIndices.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggleDone(idx)}
              aria-pressed={isDone}
              className="w-full py-3.5 px-2 -mx-2 rounded-xl flex items-start gap-3 text-left group hover:bg-[var(--bg-surface-subtle)] transition-colors"
            >
              <span
                className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                  isDone
                    ? "bg-[var(--brand-blue-600)] border-[var(--brand-blue-600)] text-white"
                    : "border-[var(--border-color)] glass-subtile group-hover:bg-white/60 dark:group-hover:bg-white/15"
                }`}
                aria-hidden="true"
              >
                {isDone && <Check className="w-3.5 h-3.5" />}
              </span>

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-sm font-bold transition-colors ${
                      isDone
                        ? "line-through text-[var(--text-muted)]"
                        : "text-[var(--text-primary)]"
                    }`}
                  >
                    {hack.title}
                  </span>
                  <span className="text-xs font-extrabold tabular-nums text-[var(--brand-link)] shrink-0">
                    -{hack.expected_pm25_reduction_pct}%
                  </span>
                </div>
                <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {hack.instructions}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
