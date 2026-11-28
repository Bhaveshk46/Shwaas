"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { calmSectionTransition, CALM_EASE } from "../../lib/motion";
import { HourlyAQIPoint, DailyAQISummary, AqiScale } from "../../types";
import { computeIndiaNaqiFromParticulates } from "../../lib/aqi-scale";
import { useI18n } from "../../hooks/useI18n";
import { useAqiScale } from "../../hooks/useAqiScale";
import { Calendar, Clock, CheckCircle, ChevronDown, ChevronUp } from "lucide-react";

interface ForecastBarProps {
  hourly: HourlyAQIPoint[];
  daily: DailyAQISummary[];
  scale?: AqiScale;
}

export function ForecastBar({ hourly, daily, scale }: ForecastBarProps) {
  const { t } = useI18n();
  const { scale: ctxScale } = useAqiScale();
  const effectiveScale = scale ?? ctxScale;
  const [mobileOpen, setMobileOpen] = useState(false);

  const firstDay = daily[0];
  const nextAvg = firstDay
    ? effectiveScale === "india"
      ? (firstDay.avg_india_naqi ?? firstDay.avg_aqi)
      : firstDay.avg_aqi
    : undefined;

  return (
    <motion.section
      {...calmSectionTransition}
      aria-labelledby="forecast-heading"
      className="mt-4 md:mt-6 glass-panel rounded-2xl p-4 sm:p-6"
    >
      {/* Mobile-only collapsible header; Desktop shows original heading */}
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        className="md:hidden w-full flex items-center justify-between gap-2 text-left"
      >
        <span className="text-base font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
          <Clock
            className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
            aria-hidden="true"
          />
          <span>
            {t("forecast_hourly")} &amp; {t("forecast_daily")}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-link)] shrink-0">
          {nextAvg !== undefined && <span>Avg {nextAvg}</span>}
          {mobileOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      <h3
        id="forecast-heading"
        className="hidden md:flex text-lg font-bold tracking-tight text-[var(--text-primary)] items-center gap-2 mb-4"
      >
        <Clock
          className="w-5 h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
          aria-hidden="true"
        />
        <span>{t("forecast_hourly")}</span>
      </h3>

      {/* Body: toggled on mobile (<md), always visible on desktop (md+) */}
      <div className={mobileOpen ? "block mt-4" : "hidden md:block"}>
        {/* Hourly Grid (8 upcoming intervals) */}
        <div
          role="region"
          aria-label="Hourly air quality forecast"
          className="grid grid-cols-4 md:grid-cols-8 gap-2 md:gap-2.5 pb-1"
        >
          {hourly.slice(0, 8).map((item, idx) => {
            const hourLabel = item.time.includes("T")
              ? item.time.split("T")[1].slice(0, 5)
              : item.time;
            const displayHourlyAqi =
              effectiveScale === "india"
                ? (item.india_naqi ?? computeIndiaNaqiFromParticulates(item.pm25, item.pm10))
                : item.aqi;
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.03, ease: CALM_EASE }}
                className={`p-2.5 md:p-3 rounded-xl text-center transition-colors ${
                  item.is_safe_window ? "bg-[#45B4ED]/14 dark:bg-[#45B4ED]/14" : "glass-subtile"
                }`}
              >
                <span className="text-xs font-semibold text-[var(--text-muted)] block">
                  {hourLabel}
                </span>
                <span className="text-lg md:text-xl font-bold text-[var(--text-primary)] block my-0.5 md:my-1">
                  {displayHourlyAqi}
                </span>
                <span className="text-xs text-[var(--text-secondary)] block">{item.pm25} µg</span>
                {item.is_safe_window && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-link)] mt-1">
                    <CheckCircle className="w-3 h-3" aria-hidden="true" /> Safe
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* 3-Day Outlook */}
        <div className="mt-5 md:mt-6 pt-4 md:pt-5 border-t border-[var(--border-color)]">
          <h4 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2 mb-3">
            <Calendar
              className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
              aria-hidden="true"
            />
            <span>{t("forecast_daily")}</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 md:gap-3">
            {daily.map((d, i) => {
              const displayAvg =
                effectiveScale === "india" ? (d.avg_india_naqi ?? d.avg_aqi) : d.avg_aqi;
              const displayMax =
                effectiveScale === "india" ? (d.max_india_naqi ?? d.max_aqi) : d.max_aqi;
              return (
                <div
                  key={i}
                  className="p-3 md:p-3.5 rounded-xl glass-subtile flex items-center justify-between"
                >
                  <div>
                    <span className="text-xs font-semibold text-[var(--text-muted)] block">
                      {i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.date}
                    </span>
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {d.dominant_category}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-base md:text-lg font-bold text-[var(--text-primary)]">
                      {effectiveScale === "india" ? "NAQI" : "AQI"} {displayAvg}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] block">
                      Peak ~{displayMax}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
