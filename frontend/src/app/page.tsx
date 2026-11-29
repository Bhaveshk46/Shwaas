"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { MotionConfig, AnimatePresence, motion } from "motion/react";
import { Wind, Home, ClipboardList, Users, ArrowRight, Loader2 } from "lucide-react";
import { Header, DashboardTab } from "../components/common/Header";
import { DisclaimerAlert } from "../components/common/DisclaimerAlert";
import { AqiCard, FrequentCityEntry } from "../components/aqi/AqiCard";
import { ForecastBar } from "../components/aqi/ForecastBar";
import { NeighborAuthProvider } from "../hooks/useNeighborAuth";
import { useGeolocation } from "../hooks/useGeolocation";
import { useI18n } from "../hooks/useI18n";
import { fetchLiveAqi, searchCities, generateActionPlan } from "../lib/api-client";
import { CALM_EASE } from "../lib/motion";
import { AirQualitySnapshot, LifestyleProfile, PersonalizedActionPlan } from "../types";

const LifestyleForm = dynamic(
  () => import("../components/profile/LifestyleForm").then((m) => m.LifestyleForm),
  { ssr: false }
);
const RoutineTimeline = dynamic(
  () => import("../components/plan/RoutineTimeline").then((m) => m.RoutineTimeline),
  { ssr: false }
);
const PledgeTracker = dynamic(
  () => import("../components/community/PledgeTracker").then((m) => m.PledgeTracker),
  { ssr: false }
);
const NeighborAccountModal = dynamic(
  () => import("../components/community/NeighborAccountModal").then((m) => m.NeighborAccountModal),
  { ssr: false }
);
const GroundedChat = dynamic(
  () => import("../components/chat/GroundedChat").then((m) => m.GroundedChat),
  { ssr: false }
);

export default function HomePage() {
  const { lang, t } = useI18n();
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("air");

  // Geolocation & Location State
  const {
    latitude,
    longitude,
    cityName,
    country,
    error: geoError,
    loading: geoLoading,
    permissionDenied,
    requestLocation,
    setManualLocation,
  } = useGeolocation();

  // Data states
  const [aqiData, setAqiData] = useState<AirQualitySnapshot | null>(null);
  const [plan, setPlan] = useState<PersonalizedActionPlan | null>(null);
  const [loadingAqi, setLoadingAqi] = useState(true);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frequentCities, setFrequentCities] = useState<FrequentCityEntry[]>([]);
  const retryTimerRef = useRef<number | null>(null);
  const recordNextVisitRef = useRef(false);
  const prevTabRef = useRef<DashboardTab>(activeTab);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("shwaas_frequent_cities_v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setFrequentCities(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const recordFrequentCity = useCallback(
    (entry: { name: string; country?: string; latitude: number; longitude: number }) => {
      const cleanName = entry.name.trim();
      if (!cleanName || cleanName === "Current Location" || cleanName === "Detected Location") {
        return;
      }
      setFrequentCities((prev) => {
        const existingIdx = prev.findIndex(
          (c) =>
            c.name.toLowerCase() === cleanName.toLowerCase() &&
            Math.abs(c.latitude - entry.latitude) < 0.35 &&
            Math.abs(c.longitude - entry.longitude) < 0.35
        );
        let next: FrequentCityEntry[];
        const now = Date.now();
        if (existingIdx >= 0) {
          next = prev.map((c, idx) =>
            idx === existingIdx
              ? {
                  ...c,
                  country: entry.country || c.country,
                  count: c.count + 1,
                  lastUsed: now,
                }
              : c
          );
        } else {
          next = [
            ...prev,
            {
              name: cleanName,
              country: entry.country || "",
              latitude: entry.latitude,
              longitude: entry.longitude,
              count: 1,
              lastUsed: now,
            },
          ];
        }
        next.sort((a, b) => b.count - a.count || b.lastUsed - a.lastUsed);
        const trimmed = next.slice(0, 8);
        try {
          localStorage.setItem("shwaas_frequent_cities_v1", JSON.stringify(trimmed));
        } catch {
          // Ignore storage errors
        }
        return trimmed;
      });
    },
    []
  );

  // Default Lifestyle Profile
  const [profile, setProfile] = useState<LifestyleProfile>({
    city_name: "New Delhi",
    household_members: ["children", "healthy_adults"],
    health_sensitivities: ["none"],
    commute_mode: "public_transit",
    daily_commute_km: 10.0,
    home_type: "apartment_low",
    ventilation: "moderately_drafty",
    purifier_owned: false,
    cooking_fuel: "lpg_piped_gas",
    outdoor_work_hours: 1.0,
    budget_tier: "low_budget",
  });

  // Load AQI when location changes (with automatic transient retry)
  const loadAqiData = useCallback(
    async (lat: number, lon: number, city: string, countryHint = "", attempt = 0) => {
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      setLoadingAqi(true);
      setError(null);
      try {
        const data = await fetchLiveAqi(lat, lon, city, countryHint);
        setAqiData(data);
        setError(null);
        setLoadingAqi(false);
        setProfile((prev) =>
          prev.city_name === data.city_name ? prev : { ...prev, city_name: data.city_name }
        );
        if (recordNextVisitRef.current) {
          recordNextVisitRef.current = false;
          recordFrequentCity({
            name: data.city_name,
            country: data.country,
            latitude: data.latitude,
            longitude: data.longitude,
          });
        }
      } catch {
        if (attempt < 2) {
          const delayMs = 1500 * (attempt + 1);
          retryTimerRef.current = window.setTimeout(() => {
            loadAqiData(lat, lon, city, countryHint, attempt + 1);
          }, delayMs);
        } else {
          setError("Unable to retrieve real-time air quality data. Please check connection.");
          setLoadingAqi(false);
        }
      }
    },
    [recordFrequentCity]
  );

  useEffect(() => {
    loadAqiData(latitude, longitude, cityName, country);
    return () => {
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [latitude, longitude, cityName, country, loadAqiData]);

  // Recover automatically if user returns to Air or Plan after a transient disconnect
  useEffect(() => {
    const prevTab = prevTabRef.current;
    prevTabRef.current = activeTab;
    if (
      prevTab !== activeTab &&
      (activeTab === "air" || activeTab === "plan") &&
      !aqiData &&
      !loadingAqi &&
      error
    ) {
      loadAqiData(latitude, longitude, cityName, country);
    }
  }, [activeTab, aqiData, loadingAqi, error, latitude, longitude, cityName, country, loadAqiData]);

  // Auto-generate initial plan once AQI arrives
  useEffect(() => {
    if (!aqiData || plan) return;
    let cancelled = false;
    setLoadingPlan(true);
    generateActionPlan(latitude, longitude, cityName, profile, lang)
      .then((generatedPlan) => {
        if (!cancelled) setPlan(generatedPlan);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPlan(false);
      });
    return () => {
      cancelled = true;
    };
  }, [aqiData, plan, latitude, longitude, cityName, profile, lang]);

  // Select exact location from predictive suggestions or frequent quick-switch
  const handleSelectLocation = (loc: {
    latitude: number;
    longitude: number;
    name: string;
    country?: string;
  }) => {
    recordNextVisitRef.current = true;
    setManualLocation(loc.latitude, loc.longitude, loc.name, loc.country || "");
    setProfile((prev) => ({ ...prev, city_name: loc.name }));
    setPlan(null);
  };

  // Detect live browser location + record into frequent places
  const handleLocateMe = () => {
    recordNextVisitRef.current = true;
    setPlan(null);
    requestLocation();
  };

  // Handle manual city search on form submit
  const handleCitySearch = async (query: string) => {
    try {
      const matches = await searchCities(query, 5);
      if (matches && matches.length > 0) {
        const top = matches[0];
        handleSelectLocation({
          latitude: top.latitude,
          longitude: top.longitude,
          name: top.name,
          country: top.country,
        });
      } else {
        setError(`No location found matching "${query}".`);
      }
    } catch {
      setError("City search failed. Please try again.");
    }
  };

  // Generate Personalized Plan & navigate to Plan tab
  const handleProfileSubmit = async (updatedProfile: LifestyleProfile) => {
    setProfile(updatedProfile);
    setLoadingPlan(true);
    setError(null);
    setActiveTab("plan");
    try {
      const generatedPlan = await generateActionPlan(
        latitude,
        longitude,
        cityName,
        updatedProfile,
        lang
      );
      setPlan(generatedPlan);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate plan. Please try again.");
    } finally {
      setLoadingPlan(false);
    }
  };

  // Toggle Dark Mode
  const handleToggleDarkMode = () => {
    const nextMode = !darkMode;
    setDarkMode(nextMode);
    if (nextMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  const tabs: { id: DashboardTab; label: string; mobileLabel: string; icon: React.ReactNode }[] = [
    {
      id: "air",
      label: t("nav_live_aqi"),
      mobileLabel: lang === "hi" ? "हवा" : "Air",
      icon: <Wind className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: "home",
      label: t("nav_profile"),
      mobileLabel: lang === "hi" ? "घर" : "Home",
      icon: <Home className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: "plan",
      label: t("nav_plan"),
      mobileLabel: lang === "hi" ? "योजना" : "Plan",
      icon: <ClipboardList className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: "community",
      label: t("nav_community"),
      mobileLabel: lang === "hi" ? "समुदाय" : "Community",
      icon: <Users className="w-4 h-4" aria-hidden="true" />,
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <NeighborAuthProvider>
        <div
          className={`min-h-screen flex flex-col text-[var(--text-primary)] transition-colors ${darkMode ? "dark" : ""}`}
        >
          {/* Glassmorphic Header */}
          <Header
            darkMode={darkMode}
            onToggleDarkMode={handleToggleDarkMode}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
          <NeighborAccountModal />

          {/* Main Semantic Landmark (clean, clutter-free top) */}
          <main
            id="main-content"
            className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 pb-28 md:pb-12"
          >
            {activeTab !== "community" && (
              <div className="mb-4 sm:mb-6">
                <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
                  {t("hero_title")}
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5 sm:mt-1">
                  {t("hero_subtitle")}
                </p>
              </div>
            )}

            {/* Compact Severe Alert (only on Air tab when AQI >= 201, dismissible) */}
            {activeTab === "air" && (
              <DisclaimerAlert
                currentAqi={aqiData ? aqiData.current_aqi : 150}
                category={aqiData ? aqiData.category : "Moderate"}
              />
            )}

            {activeTab !== "community" && error && (
              <div
                role="alert"
                className="p-4 mb-6 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200 border border-red-300 dark:border-red-800 text-sm flex flex-wrap items-center justify-between gap-3"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => loadAqiData(latitude, longitude, cityName)}
                  className="px-3.5 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold min-h-[44px] transition-colors shrink-0"
                >
                  Retry Connection
                </button>
              </div>
            )}

            {/* Tab Panels */}
            <AnimatePresence mode="wait" initial={false}>
              {activeTab === "air" && (
                <motion.div
                  key="tab-air"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: CALM_EASE }}
                  role="tabpanel"
                >
                  {loadingAqi && !aqiData && (
                    <div
                      role="status"
                      aria-live="polite"
                      aria-busy="true"
                      aria-label="Loading live air quality snapshot"
                      className="space-y-4 md:space-y-6"
                    >
                      <div className="glass-card rounded-2xl p-4 sm:p-6 space-y-5 min-h-[380px] sm:min-h-[410px]">
                        <div className="flex items-center gap-3 text-sm font-semibold text-[var(--brand-link)] dark:text-[var(--brand-sky-300)]">
                          <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                          <span>
                            {geoLoading
                              ? "Detecting your approximate location..."
                              : "Loading live air quality & forecast..."}
                          </span>
                        </div>
                        <div className="animate-pulse space-y-5">
                          <div className="h-7 w-56 rounded bg-[var(--border-color)]" />
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
                            <div className="h-36 rounded-xl bg-[var(--bg-surface-subtle)]" />
                            <div className="h-36 rounded-xl bg-[var(--bg-surface-subtle)]" />
                            <div className="h-36 rounded-xl bg-[var(--bg-surface-subtle)]" />
                          </div>
                          <div className="h-14 rounded-xl bg-[var(--bg-surface-subtle)]" />
                        </div>
                      </div>
                      <div className="hidden md:block glass-panel rounded-2xl p-6 min-h-[320px] animate-pulse">
                        <div className="h-5 w-40 rounded bg-[var(--border-color)] mb-4" />
                        <div className="grid grid-cols-8 gap-2.5 mb-6">
                          {Array.from({ length: 8 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="h-24 rounded-xl bg-[var(--bg-surface-subtle)]"
                            />
                          ))}
                        </div>
                        <div className="h-20 rounded-xl bg-[var(--bg-surface-subtle)]" />
                      </div>
                    </div>
                  )}

                  {!loadingAqi && !aqiData && (
                    <div className="glass-card rounded-2xl p-6 text-center space-y-3">
                      <p className="text-base font-bold text-[var(--text-primary)]">
                        Waiting for live air quality data
                      </p>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Ensure the backend service is running or tap retry to reconnect.
                      </p>
                      <button
                        type="button"
                        onClick={() => loadAqiData(latitude, longitude, cityName)}
                        className="px-5 py-2.5 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-sm font-semibold min-h-[44px] transition-colors"
                      >
                        Retry Live Air Data
                      </button>
                    </div>
                  )}

                  {aqiData && (
                    <>
                      <AqiCard
                        aqiData={aqiData}
                        onSearchCity={handleCitySearch}
                        onSelectLocation={handleSelectLocation}
                        frequentCities={frequentCities}
                        onLocateMe={handleLocateMe}
                        loading={loadingAqi || geoLoading}
                        locating={geoLoading}
                        geoError={geoError}
                        permissionDenied={permissionDenied}
                      />
                      <ForecastBar
                        hourly={aqiData.hourly_forecast}
                        daily={aqiData.daily_forecast}
                      />
                      <div className="mt-6 hidden md:flex flex-wrap items-center justify-between gap-3 glass-panel rounded-2xl p-4 sm:p-5">
                        <div>
                          <p className="text-sm font-bold text-[var(--text-primary)]">
                            Want steps tailored to your home &amp; travel?
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            See how much pollution your family can avoid today.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveTab("home")}
                            className="px-4 py-2 rounded-xl border border-[var(--border-color)] glass-subtile text-xs font-semibold text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15 transition-colors"
                          >
                            Customize Home
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab("plan")}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-xs font-semibold transition-colors"
                          >
                            <span>View Your Plan</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </motion.div>
              )}

              {activeTab === "home" && (
                <motion.div
                  key="tab-home"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: CALM_EASE }}
                  role="tabpanel"
                >
                  <LifestyleForm
                    initialProfile={profile}
                    onProfileSubmit={handleProfileSubmit}
                    loading={loadingPlan}
                  />
                </motion.div>
              )}

              {activeTab === "plan" && (
                <motion.div
                  key="tab-plan"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: CALM_EASE }}
                  role="tabpanel"
                >
                  {loadingPlan && (
                    <div
                      role="status"
                      aria-live="polite"
                      aria-busy="true"
                      aria-label="Preparing your personalized clean air plan"
                      className="glass-card rounded-2xl p-6 space-y-4"
                    >
                      <div className="flex items-center gap-3 text-sm font-semibold text-[var(--brand-link)] dark:text-[var(--brand-sky-300)]">
                        <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                        <span>Tailoring your clean air routines, home hacks &amp; swaps...</span>
                      </div>
                      <div className="animate-pulse space-y-4">
                        <div className="h-6 w-64 rounded bg-[var(--border-color)]" />
                        <div className="h-32 rounded-xl bg-[var(--bg-surface-subtle)]" />
                        <div className="h-24 rounded-xl bg-[var(--bg-surface-subtle)]" />
                      </div>
                    </div>
                  )}
                  {!loadingPlan && plan && <RoutineTimeline plan={plan} />}
                  {!loadingPlan && !plan && (
                    <div className="glass-card rounded-2xl p-6 text-center space-y-3">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        No plan generated yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("home")}
                        className="px-5 py-2.5 rounded-xl bg-[var(--brand-navy-900)] text-white text-sm font-semibold"
                      >
                        Set Up Your Home Profile
                      </button>
                    </div>
                  )}
                </motion.div>
              )}

              {activeTab === "community" && (
                <motion.div
                  key="tab-community"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: CALM_EASE }}
                  role="tabpanel"
                >
                  <PledgeTracker />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* Floating Glassmorphic Chat Assistant (hidden on Community tab to keep it community-only) */}
          {activeTab !== "community" && (
            <GroundedChat
              currentAqi={aqiData ? aqiData.current_aqi : 150}
              indiaNaqi={aqiData?.india_naqi}
              cityName={cityName}
              householdSummary={profile.household_members.join(", ")}
            />
          )}

          {/* Mobile Fixed Bottom Navigation Bar */}
          <nav
            aria-label="Mobile sections"
            role="tablist"
            className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 dark:bg-[#07152e]/95 backdrop-blur-2xl border-t border-[var(--border-color)] shadow-lg grid grid-cols-4 gap-1 px-2 py-1.5"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl text-xs font-semibold transition-colors ${
                    isActive
                      ? "bg-[var(--brand-blue-600)] text-white"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {tab.icon}
                  <span className="truncate max-w-full">{tab.mobileLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Footer (Calm non-medical note on health tabs; community-focused on Community tab) */}
          <footer className="mt-8 border-t border-[var(--border-color)] glass-panel pt-6 pb-24 md:pb-6 text-center text-xs text-[var(--text-muted)]">
            <div className="max-w-6xl mx-auto px-4 space-y-1.5">
              {activeTab === "community" ? (
                <p className="text-[var(--text-secondary)]">
                  <strong>Shwaas Neighborhood Circle</strong> • Local tips, wins, photos &amp; voice
                  notes shared by families nearby
                </p>
              ) : (
                <>
                  <p className="text-[var(--text-secondary)]">
                    <strong>Note:</strong> {t("disclaimer_badge")}. Estimates are based on outdoor
                    air data and home habits.
                  </p>
                  <p>
                    <strong>Shwaas (AirAssist)</strong> • WAQI + Open-Meteo • Google Gemini • US AQI
                    &amp; India NAQI
                  </p>
                </>
              )}
            </div>
          </footer>
        </div>
      </NeighborAuthProvider>
    </MotionConfig>
  );
}
