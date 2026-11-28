"use client";

import React from "react";
import { motion } from "motion/react";
import { CALM_EASE } from "../../lib/motion";
import {
  computeIndiaNaqiFromParticulates,
  getIndiaNaqiCategory,
  getScaleLabel,
} from "../../lib/aqi-scale";
import { AirQualitySnapshot } from "../../types";
import { useAqiScale } from "../../hooks/useAqiScale";

/**
 * Accessible two-way scale switcher between US EPA AQI and India CPCB NAQI.
 */
export function AqiScaleToggle() {
  const { scale, setScale } = useAqiScale();

  return (
    <div
      role="group"
      aria-label="Select air quality index scale"
      className="inline-flex items-center rounded-xl p-1 glass-subtile border border-[var(--border-color)]"
    >
      <button
        type="button"
        aria-pressed={scale === "us"}
        onClick={() => setScale("us")}
        className={`min-h-[40px] sm:min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
          scale === "us"
            ? "bg-[var(--brand-navy-900)] text-white shadow-sm"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        US AQI
      </button>
      <button
        type="button"
        aria-pressed={scale === "india"}
        onClick={() => setScale("india")}
        className={`min-h-[40px] sm:min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
          scale === "india"
            ? "bg-[var(--brand-navy-900)] text-white shadow-sm"
            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        India NAQI
      </button>
    </div>
  );
}

/**
 * Renders the primary Air Score readout formatted for either US AQI or India NAQI.
 */
export function AqiScoreDisplay({
  aqiData,
  scoreColor,
}: {
  aqiData: AirQualitySnapshot;
  scoreColor?: string;
}) {
  const { scale } = useAqiScale();
  const isIndia = scale === "india";
  const naqiValue =
    aqiData.india_naqi ?? computeIndiaNaqiFromParticulates(aqiData.pm25, aqiData.pm10);
  const displayValue = isIndia ? naqiValue : aqiData.current_aqi;
  const displayLabel = isIndia ? getScaleLabel("india") : "Today's Air Score";
  const displaySubtext = isIndia
    ? `CPCB: ${aqiData.india_naqi_category ?? getIndiaNaqiCategory(naqiValue)} (US ${aqiData.current_aqi})`
    : null;

  return (
    <div>
      <span className="text-xs font-semibold tracking-wider uppercase text-[var(--text-muted)]">
        {displayLabel}
      </span>
      <div className="flex items-baseline gap-2 my-1">
        <motion.span
          key={`${scale}-${displayValue}`}
          initial={{ opacity: 0.7, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2, ease: CALM_EASE }}
          className="text-5xl sm:text-6xl font-black text-[var(--text-primary)] tracking-tight tabular-nums"
          style={scoreColor ? { color: scoreColor } : undefined}
          aria-label={`Current ${isIndia ? "India NAQI" : "AQI"} is ${displayValue}`}
        >
          {displayValue}
        </motion.span>
        <span className="text-sm font-semibold text-[var(--text-muted)]">/ 500</span>
      </div>
      {displaySubtext && (
        <span className="text-xs font-medium text-[var(--text-secondary)] block">
          {displaySubtext}
        </span>
      )}
    </div>
  );
}
