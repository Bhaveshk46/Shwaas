"use client";

import React from "react";
import { motion } from "motion/react";
import { ArrowLeft, FileText } from "lucide-react";
import { DirectImpactEstimate } from "../../types";
import { CALM_EASE } from "../../lib/motion";

interface MethodologyViewProps {
  impact: DirectImpactEstimate;
  onBack: () => void;
}

export function MethodologyView({ impact, onBack }: MethodologyViewProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: CALM_EASE }}
      aria-labelledby="methodology-heading"
      className="glass-card rounded-2xl p-5 sm:p-7 space-y-6"
    >
      {/* Back Navigation + Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-color)]">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 -ml-3 rounded-xl text-sm font-semibold text-[var(--brand-link)] hover:bg-[var(--bg-surface-subtle)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Your Plan</span>
          </button>
          <h2
            id="methodology-heading"
            className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2.5"
          >
            <FileText
              className="w-5 h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
              aria-hidden="true"
            />
            <span>How We Calculated Your Impact</span>
          </h2>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="text-xs text-[var(--text-muted)] block">Estimated dust cut</span>
          <span className="text-2xl font-black tabular-nums text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]">
            -{impact.pm25_exposure_cut_pct}%
          </span>
        </div>
      </div>

      {/* Methodology Overview */}
      <div className="p-4 rounded-xl glass-subtile space-y-1.5">
        <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
          {impact.formula_methodology_note}
        </p>
        <p className="text-xs text-[var(--text-muted)]">{impact.confidence_interval}</p>
      </div>

      {/* Step-by-Step Formula Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {impact.calculation_steps.map((step, idx) => (
          <div key={idx} className="p-4 rounded-xl glass-subtile space-y-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{step.step_title}</h3>
            <code className="block px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] text-[var(--brand-link)] font-mono text-xs overflow-x-auto">
              {step.formula_symbolic}
            </code>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              <strong className="text-[var(--text-primary)]">Inputs:</strong>{" "}
              {step.variables_applied}
            </p>
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Result: {step.calculated_value}
            </p>
            <p className="text-xs text-[var(--text-muted)] italic">
              Source: {step.scientific_citation}
            </p>
          </div>
        ))}
      </div>
    </motion.section>
  );
}
