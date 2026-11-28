"use client";

import { AqiScaleToggle, AqiScoreDisplay } from "./AqiScaleControls";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { calmSectionTransition } from "../../lib/motion";
import { GeocodedCityResult, searchCities } from "../../lib/api-client";
import {
  MapPin,
  Search,
  Crosshair,
  Clock,
  AlertTriangle,
  Smile,
  ShieldAlert,
  Biohazard,
  Siren,
  Footprints,
  Shield,
  DoorClosed,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import { AirQualitySnapshot } from "../../types";
import { useI18n } from "../../hooks/useI18n";
import { useAqiScale } from "../../hooks/useAqiScale";
import {
  computeIndiaNaqiFromParticulates,
  getIndiaNaqiCategory,
  getMeterPercent,
} from "../../lib/aqi-scale";

export interface FrequentCityEntry {
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
  count: number;
  lastUsed: number;
}

interface AqiCardProps {
  aqiData: AirQualitySnapshot;
  onSearchCity: (city: string) => void;
  onSelectLocation?: (loc: {
    latitude: number;
    longitude: number;
    name: string;
    country?: string;
  }) => void;
  frequentCities?: FrequentCityEntry[];
  onLocateMe: () => void;
  loading: boolean;
  locating?: boolean;
  geoError?: string | null;
  permissionDenied: boolean;
}

function getCategoryIcon(cat: string) {
  switch (cat) {
    case "Good":
      return (
        <Smile className="w-5 h-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
      );
    case "Moderate":
    case "Satisfactory":
      return (
        <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
      );
    case "Unhealthy for Sensitive Groups":
    case "Moderately Polluted":
      return (
        <ShieldAlert className="w-5 h-5 text-orange-700 dark:text-orange-400" aria-hidden="true" />
      );
    case "Unhealthy":
    case "Poor":
    case "Poor":
      return (
        <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-400" aria-hidden="true" />
      );
    case "Very Unhealthy":
    case "Very Poor":
      return (
        <Biohazard className="w-5 h-5 text-purple-700 dark:text-purple-400" aria-hidden="true" />
      );
    case "Hazardous":
    case "Severe":
      return <Siren className="w-5 h-5 text-rose-800 dark:text-rose-400" aria-hidden="true" />;
    default:
      return <AlertTriangle className="w-5 h-5" aria-hidden="true" />;
  }
}

function getCategoryAccent(cat: string) {
  switch (cat) {
    case "Good":
      return "bg-emerald-600";
    case "Moderate":
    case "Satisfactory":
      return "bg-amber-500";
    case "Unhealthy for Sensitive Groups":
    case "Moderately Polluted":
      return "bg-orange-600";
    case "Unhealthy":
    case "Poor":
      return "bg-red-600";
    case "Very Unhealthy":
    case "Very Poor":
      return "bg-purple-600";
    case "Hazardous":
    case "Severe":
      return "bg-rose-800";
    default:
      return "bg-slate-500";
  }
}

function getQuickEverydayGuidance(aqi: number) {
  if (aqi <= 50) {
    return {
      outdoor: "Great for outdoor play",
      mask: "No mask needed",
      windows: "Open for fresh air",
    };
  }
  if (aqi <= 100) {
    return {
      outdoor: "Okay for short play",
      mask: "Optional near heavy traffic",
      windows: "Open midday (12–3 PM)",
    };
  }
  if (aqi <= 150) {
    return {
      outdoor: "Short walks only (midday)",
      mask: "Recommended for kids & seniors",
      windows: "Open 15 mins at 1 PM only",
    };
  }
  if (aqi <= 200) {
    return {
      outdoor: "Keep kids & sports indoors",
      mask: "Wear a snug N95 outside",
      windows: "Keep closed & seal drafts",
    };
  }
  return {
    outdoor: "Stay indoors — avoid exertion",
    mask: "N95 mask required outside",
    windows: "Keep tightly shut all day",
  };
}

export function AqiCard({
  aqiData,
  onSearchCity,
  onSelectLocation,
  frequentCities = [],
  onLocateMe,
  loading,
  locating = false,
  geoError = null,
  permissionDenied,
}: AqiCardProps) {
  const { t } = useI18n();
  const { scale } = useAqiScale();
  const [searchInput, setSearchInput] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodedCityResult[]>([]);
  const [searchingCities, setSearchingCities] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchingCities(false);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    setSearchingCities(true);
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchCities(trimmed, 7);
        if (!cancelled) {
          setSuggestions(results);
          setDropdownOpen(true);
          setActiveIndex(-1);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSearchingCities(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const pickSuggestion = (city: GeocodedCityResult) => {
    setDropdownOpen(false);
    setSuggestions([]);
    setSearchInput("");
    setMobileSearchOpen(false);
    if (onSelectLocation) {
      onSelectLocation({
        latitude: city.latitude,
        longitude: city.longitude,
        name: city.name,
        country: city.country,
      });
    } else {
      onSearchCity(city.name);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      pickSuggestion(suggestions[activeIndex]);
      return;
    }
    if (searchInput.trim()) {
      setDropdownOpen(false);
      onSearchCity(searchInput.trim());
      setSearchInput("");
      setMobileSearchOpen(false);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || suggestions.length === 0) {
      if (e.key === "Escape") setDropdownOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
    }
  };

  const isIndiaScale = scale === "india";
  const activeScore = isIndiaScale
    ? (aqiData.india_naqi ?? computeIndiaNaqiFromParticulates(aqiData.pm25, aqiData.pm10))
    : aqiData.current_aqi;
  const activeCategory: string = isIndiaScale
    ? (aqiData.india_naqi_category ?? getIndiaNaqiCategory(activeScore))
    : aqiData.category;
  const dotColor = getCategoryAccent(activeCategory);
  const quick = getQuickEverydayGuidance(aqiData.current_aqi);
  const meterPercent = getMeterPercent(activeScore, scale);
  const whoRatio = Math.max(Math.round((aqiData.pm25 / 15) * 10) / 10, 0.1);

  return (
    <motion.section
      id="live-aqi-section"
      {...calmSectionTransition}
      aria-labelledby="live-aqi-heading"
      aria-busy={loading}
      className="relative overflow-hidden glass-card rounded-2xl p-4 sm:p-6 transition-colors"
    >
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 rounded-xl bg-[var(--brand-sky-100)]/90 dark:bg-[#0b274d]/90 border border-[var(--brand-sky-300)]/40 px-3 py-2 flex items-center gap-2.5 text-xs font-semibold text-[var(--brand-link)] dark:text-[var(--brand-sky-300)]"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>
            {locating
              ? "Detecting your approximate location..."
              : "Updating live air quality data..."}
          </span>
        </div>
      )}
      {/* Top Location Bar & Mobile Search Toggle */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 md:gap-4 mb-3 md:mb-4">
        <div className="w-full md:w-auto flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="live-aqi-heading"
              className="text-lg sm:text-2xl font-bold tracking-tight flex items-center gap-1.5 sm:gap-2 min-w-0"
            >
              <MapPin
                className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)] shrink-0"
                aria-hidden="true"
              />
              <span className="text-[var(--text-primary)] truncate">{aqiData.city_name}</span>
              <span className="text-xs font-normal text-[var(--text-muted)] shrink-0">
                ({aqiData.country})
              </span>
            </h2>

            {/* Mobile-only compact Locate + Change City controls */}
            <div className="md:hidden flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onLocateMe}
                disabled={loading}
                aria-label="Use current location"
                className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg glass-subtile border border-[var(--border-color)] text-xs font-semibold whitespace-nowrap text-[var(--brand-link)] dark:text-[var(--brand-sky-300)]"
              >
                {locating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{locating ? "Locating..." : "Locate"}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-expanded={mobileSearchOpen}
                className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg glass-subtile border border-[var(--border-color)] text-xs font-semibold whitespace-nowrap text-[var(--brand-link)]"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>City</span>
                {mobileSearchOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>{scale === "india" ? "India NAQI Scale (0–500)" : t("aqi_scale_label")}</span>
              <span aria-hidden="true">•</span>
              <span>
                Updated{" "}
                {new Date(aqiData.timestamp).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              {aqiData.data_source && (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`inline-block w-1.5 h-1.5 rounded-full ${aqiData.data_source.includes("WAQI") ? "bg-emerald-500" : "bg-blue-400"}`}
                    />
                    {aqiData.data_source.includes("WAQI") ? "Gov. Station" : "Atmospheric Model"}
                  </span>
                </>
              )}
            </p>
            <div className="self-start sm:self-auto shrink-0">
              <AqiScaleToggle />
            </div>
          </div>
        </div>

        {/* City Search & Geolocation Controls (always visible on md+, toggled on mobile) */}
        <form
          onSubmit={handleSearchSubmit}
          className={`${mobileSearchOpen ? "flex" : "hidden"} md:flex flex-wrap items-center gap-2`}
        >
          <div ref={searchWrapperRef} className="relative flex-1 sm:flex-initial">
            <input
              type="text"
              suppressHydrationWarning
              value={searchInput}
              onFocus={() => {
                if (suggestions.length > 0 || searchInput.trim().length >= 2) {
                  setDropdownOpen(true);
                }
              }}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (e.target.value.trim().length >= 2) setDropdownOpen(true);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder={t("search_placeholder")}
              role="combobox"
              aria-expanded={dropdownOpen}
              aria-autocomplete="list"
              aria-controls="city-suggestions-listbox"
              className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-lg text-sm border border-[var(--border-color)] glass-subtile placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-sky-400)]"
              aria-label="Search city for air quality data"
            />
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-3 pointer-events-none"
              aria-hidden="true"
            />

            {dropdownOpen && searchInput.trim().length >= 2 && (
              <ul
                id="city-suggestions-listbox"
                role="listbox"
                aria-label="City search suggestions"
                className="absolute left-0 right-0 sm:w-80 top-full mt-1.5 z-40 rounded-xl bg-white/95 dark:bg-[#07152E]/95 backdrop-blur-xl border border-[var(--border-color)] shadow-xl max-h-64 overflow-y-auto glass-scroll py-1"
              >
                {searchingCities && suggestions.length === 0 ? (
                  <li className="px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                    Searching cities...
                  </li>
                ) : suggestions.length === 0 ? (
                  <li className="px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                    No cities matching &ldquo;{searchInput.trim()}&rdquo;
                  </li>
                ) : (
                  suggestions.map((city, idx) => (
                    <li
                      key={`${city.name}-${city.latitude}-${city.longitude}`}
                      role="option"
                      aria-selected={idx === activeIndex}
                    >
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pickSuggestion(city);
                        }}
                        className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 transition-colors min-h-[44px] ${
                          idx === activeIndex
                            ? "bg-[var(--brand-blue-600)]/12 text-[var(--brand-link)]"
                            : "hover:bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                        }`}
                      >
                        <MapPin
                          className="w-4 h-4 text-[var(--brand-link)] mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="text-sm font-semibold block truncate">{city.name}</span>
                          <span className="text-xs text-[var(--text-muted)] block truncate">
                            {[city.admin1, city.country].filter(Boolean).join(", ")}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-sm font-semibold inline-flex items-center gap-1.5 focus:outline-none transition-colors disabled:opacity-75"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Loading...</span>
              </>
            ) : (
              "Go"
            )}
          </button>

          <button
            type="button"
            onClick={onLocateMe}
            disabled={loading}
            title="Detect real location"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] focus:outline-none transition-colors disabled:opacity-75"
            aria-label="Detect Location"
          >
            {locating ? (
              <Loader2
                className="w-4 h-4 animate-spin text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
                aria-hidden="true"
              />
            ) : (
              <Crosshair
                className={`w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)] ${
                  loading ? "animate-pulse" : ""
                }`}
                aria-hidden="true"
              />
            )}
            <span className="hidden sm:inline">
              {locating ? "Detecting..." : "Detect Location"}
            </span>
          </button>
        </form>
      </div>

      {/* Personalized Frequent Searches Quick Switch */}
      <div
        className={`${mobileSearchOpen ? "flex" : "hidden"} md:flex flex-wrap items-center gap-2 mb-5 md:mb-6`}
      >
        {frequentCities.length > 0 ? (
          <>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Your frequent places:
            </span>
            {frequentCities.slice(0, 5).map((city) => {
              const isCurrent =
                aqiData.city_name.toLowerCase() === city.name.toLowerCase() &&
                Math.abs(aqiData.latitude - city.latitude) < 0.25;
              return (
                <button
                  key={`${city.name}-${city.latitude.toFixed(2)}`}
                  type="button"
                  onClick={() => {
                    if (onSelectLocation) {
                      onSelectLocation(city);
                    } else {
                      onSearchCity(city.name);
                    }
                    setMobileSearchOpen(false);
                  }}
                  className={`min-h-[44px] px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    isCurrent
                      ? "bg-[var(--brand-blue-600)] text-white"
                      : "glass-subtile text-[var(--text-secondary)] hover:text-[var(--brand-link)]"
                  }`}
                >
                  {city.name}
                </button>
              );
            })}
          </>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">
            Search any city or tap Detect Location — your frequent places will appear here.
          </span>
        )}
      </div>

      {permissionDenied && (
        <div
          role="status"
          className="mb-4 p-3 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs dark:bg-amber-950/40 dark:text-amber-200"
        >
          {t("gps_denied")}
        </div>
      )}

      {!permissionDenied && geoError && (
        <div
          role="status"
          className="mb-4 p-3 rounded-lg bg-sky-50 text-sky-900 border border-sky-200 text-xs dark:bg-sky-950/40 dark:text-sky-200"
        >
          {geoError}
        </div>
      )}

      {/* Main AQI Gauge, Dust Breakdown & Best Window */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 items-stretch">
        {/* Numerical AQI + Visual Scale Bar */}
        <div className="flex flex-col justify-between">
          <div>
            <AqiScoreDisplay aqiData={aqiData} />

            <div className="mt-1 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg glass-subtile text-sm font-bold text-[var(--text-primary)]">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`}
                aria-hidden="true"
              />
              {getCategoryIcon(activeCategory)}
              <span>{activeCategory}</span>
            </div>
          </div>

          {/* Visual 0-500 Air Scale Meter */}
          <div className="mt-4">
            <div
              className="relative h-2.5 w-full rounded-full overflow-hidden flex"
              aria-hidden="true"
            >
              <div className="flex-1 bg-emerald-600" />
              <div className="flex-1 bg-amber-500" />
              <div className="flex-1 bg-orange-600" />
              <div className="flex-1 bg-red-600" />
              <div className="flex-1 bg-purple-700" />
              <div className="flex-1 bg-rose-900" />
            </div>
            <div className="relative h-3" aria-hidden="true">
              <div
                data-testid="aqi-meter-dot"
                className="absolute top-0.5 w-3 h-3 rounded-full bg-[var(--text-primary)] border-2 border-[var(--bg-surface)] -translate-x-1/2 transition-all duration-300"
                style={{ left: `${meterPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-[var(--text-muted)] font-medium">
              <span>{isIndiaScale ? "0 Good" : "0 Clean"}</span>
              <span>{isIndiaScale ? "200 Poor" : "150 Unhealthy"}</span>
              <span>{isIndiaScale ? "400+ Severe" : "300+ Severe"}</span>
            </div>
          </div>
        </div>

        {/* Plain-English Dust Breakdown */}
        <div className="grid grid-cols-2 gap-3 p-4 rounded-xl glass-subtile">
          <div className="pr-2">
            <span className="text-xs text-[var(--text-muted)] block font-medium">
              Tiny Dust (PM2.5)
            </span>
            <span className="text-2xl font-bold text-[var(--brand-navy-900)] dark:text-[var(--text-primary)]">
              {aqiData.pm25}
            </span>
            <span className="text-xs text-[var(--text-secondary)] block">µg/m³</span>
          </div>
          <div className="pl-2 border-l border-[var(--border-color)]">
            <span className="text-xs text-[var(--text-muted)] block font-medium">
              Coarse Dust (PM10)
            </span>
            <span className="text-2xl font-bold text-[var(--brand-navy-900)] dark:text-[var(--text-primary)]">
              {aqiData.pm10}
            </span>
            <span className="text-xs text-[var(--text-secondary)] block">µg/m³</span>
          </div>
          <div className="col-span-2 pt-2 border-t border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
            {aqiData.pm25 > 15 ? (
              <span>
                Tiny breathable dust is <strong>~{whoRatio}× higher</strong> than the WHO daily safe
                guideline.
              </span>
            ) : (
              <span>Tiny dust levels are within safe daily limits today.</span>
            )}
          </div>
        </div>

        {/* Best Safe Window Today */}
        <div className="p-4 rounded-xl glass-subtile flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-link)]">
              <Clock
                className="w-4 h-4 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)]"
                aria-hidden="true"
              />
              <span>{t("safe_window_title")}</span>
            </div>
            {aqiData.best_window_today ? (
              <div className="mt-2">
                <p className="text-2xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)]">
                  {aqiData.best_window_today.start_time} – {aqiData.best_window_today.end_time}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Cleanest afternoon window (AQI ~{aqiData.best_window_today.expected_aqi}) when
                  sunlight helps lift trapped smog.
                </p>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
                  Short Essential Trips Only
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Heavy smog is sitting low all day. If you must step out, aim for 1:00–3:30 PM and
                  wear a snug N95 mask.
                </p>
              </div>
            )}
          </div>

          {/* Balanced Footer Strip so the card never has empty dead space */}
          <div className="pt-2.5 border-t border-[var(--border-color)] flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">Peak smog hours</span>
            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
              07:00–10:00 &amp; 19:00–22:00
            </span>
          </div>
        </div>
      </div>

      {/* 3 Instant Everyday Answers (Zero Jargon) */}
      <div className="mt-5 pt-5 border-t border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="flex items-center gap-3 p-3 rounded-xl glass-subtile">
          <Footprints
            className="w-5 h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)] shrink-0"
            aria-hidden="true"
          />
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
              Outdoor Play
            </span>
            <span className="text-sm font-bold text-[var(--text-primary)]">{quick.outdoor}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-xl glass-subtile">
          <Shield
            className="w-5 h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)] shrink-0"
            aria-hidden="true"
          />
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
              Mask Check
            </span>
            <span className="text-sm font-bold text-[var(--text-primary)]">{quick.mask}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-xl glass-subtile">
          <DoorClosed
            className="w-5 h-5 text-[var(--brand-blue-600)] dark:text-[var(--brand-sky-400)] shrink-0"
            aria-hidden="true"
          />
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block">
              Windows
            </span>
            <span className="text-sm font-bold text-[var(--text-primary)]">{quick.windows}</span>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
