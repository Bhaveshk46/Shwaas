"use client";

import React from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { Sun, Moon } from "lucide-react";
import { useI18n } from "../../hooks/useI18n";
import { useNeighborAuth } from "../../hooks/useNeighborAuth";
import { resolveBackendMediaUrl } from "../../lib/api-client";

export type DashboardTab = "air" | "home" | "plan" | "community";

interface HeaderProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  activeTab?: DashboardTab;
  onTabChange?: (tab: DashboardTab) => void;
}

export function Header({
  darkMode,
  onToggleDarkMode,
  activeTab = "air",
  onTabChange,
}: HeaderProps) {
  const { t } = useI18n();
  const { user, openModal } = useNeighborAuth();

  const navItems: { id: DashboardTab; label: string }[] = [
    { id: "air", label: t("nav_live_aqi") },
    { id: "home", label: t("nav_profile") },
    { id: "plan", label: t("nav_plan") },
    { id: "community", label: t("nav_community") },
  ];

  const profileAvatarSrc =
    resolveBackendMediaUrl(user?.avatar_url || "/avatars/cartoon-1.svg") ||
    "/avatars/cartoon-1.svg";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--border-color)] bg-white/90 md:bg-[var(--bg-surface)] dark:bg-[#07152e]/92 md:dark:bg-[var(--bg-surface)] backdrop-blur-xl transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 md:h-20 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Logo (transparent in both light & dark modes) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onTabChange?.("air")}
            className="p-0.5 rounded-lg focus:outline-none text-left"
            aria-label="Go to Air Now tab"
          >
            <Image
              src={
                darkMode
                  ? "/Shwaas_Clean_Air_Urban_Logo_dark.webp"
                  : "/Shwaas_Clean_Air_Urban_Logo.webp"
              }
              alt="Shwaas – clean air for urban families"
              width={145}
              height={50}
              priority
              className="h-8 md:h-10 w-auto object-contain"
            />
          </button>
        </div>

        {/* Desktop Quick Tab Navigation */}
        {onTabChange && (
          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-1.5 p-1 rounded-2xl glass-subtile border border-[var(--border-color)]"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "text-white"
                      : "text-[var(--text-secondary)] hover:text-[var(--brand-link)]"
                  }`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[var(--brand-blue-600)] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Global Top-Right Controls: Dark mode & Cartoon Profile Logo */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            onClick={onToggleDarkMode}
            className="p-2.5 rounded-xl border border-[var(--border-color)] glass-subtile text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15 focus:outline-none transition-colors"
            aria-label={darkMode ? t("light_mode") : t("dark_mode")}
          >
            {darkMode ? (
              <Sun className="w-5 h-5 text-[#FEA32A]" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5 text-[var(--brand-blue-600)]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={openModal}
            aria-label={
              user ? `Open profile for ${user.display_name}` : "Sign in or create neighbor profile"
            }
            className="relative inline-flex items-center gap-2 p-1 pr-1 sm:pr-3 rounded-full border border-[var(--border-color)] glass-subtile hover:bg-white/60 dark:hover:bg-white/15 transition-colors min-h-[44px]"
          >
            <Image
              src={profileAvatarSrc}
              alt=""
              width={32}
              height={32}
              unoptimized
              className="w-8 h-8 rounded-full object-cover shrink-0"
            />
            <span className="hidden sm:inline text-xs font-semibold text-[var(--text-primary)] max-w-[100px] truncate">
              {user ? user.display_name.split(" ")[0] : "Sign In"}
            </span>
            {user && (
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
