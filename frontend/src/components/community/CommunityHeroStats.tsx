"use client";

import React, { useState } from "react";
import { Check, ChevronDown, Share2, Users } from "lucide-react";
import { WEEKLY_GOAL_KG } from "./communityData";

interface CommunityHeroStatsProps {
  totalFamilies: number;
  totalCo2Saved: number;
  totalPosts: number;
  totalCheers: number;
  hasJoinedWave: boolean;
  onToggleJoinWave: () => void;
}

export function CommunityHeroStats({
  totalFamilies,
  totalCo2Saved,
  totalPosts,
  totalCheers,
  hasJoinedWave,
  onToggleJoinWave,
}: CommunityHeroStatsProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [mobileStatsOpen, setMobileStatsOpen] = useState(false);

  const dynamicTargetKg =
    totalCo2Saved < 100
      ? 100
      : totalCo2Saved < 500
        ? 500
        : totalCo2Saved < 1500
          ? 1500
          : WEEKLY_GOAL_KG * 60;
  const goalPct = Math.min(Math.round((totalCo2Saved / dynamicTargetKg) * 100), 100);
  const remainingKg = Math.max(0, Math.round((dynamicTargetKg - totalCo2Saved) * 10) / 10);

  const handleInviteNeighbor = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: "Shwaas Neighborhood Circle",
          text: "Join our neighborhood clean-air circle — share a quick tip, carpool seat, photo, or voice note!",
          url: shareUrl,
        });
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2500);
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard && shareUrl) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2500);
      }
    } catch {
      // Fallback if share sheet was dismissed or clipboard restricted
      try {
        if (typeof navigator !== "undefined" && navigator.clipboard && shareUrl) {
          await navigator.clipboard.writeText(shareUrl);
          setCopiedLink(true);
          window.setTimeout(() => setCopiedLink(false), 2500);
        }
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  return (
    <section
      aria-labelledby="community-heading"
      className="glass-card rounded-2xl p-4 sm:p-5 lg:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 lg:gap-6">
        <div className="max-w-2xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-link)]">
              <span
                className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>Live Circle &middot; {totalPosts} stories</span>
            </div>

            <button
              type="button"
              onClick={() => setMobileStatsOpen((prev) => !prev)}
              aria-expanded={mobileStatsOpen}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-primary)] min-h-[36px] shrink-0"
            >
              <span>Stats &middot; {goalPct}%</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform duration-200 ${mobileStatsOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          <h1
            id="community-heading"
            className="text-lg sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-[var(--text-primary)] mt-1 lg:mt-1.5"
          >
            Breathe Together, Lift Your Street
          </h1>

          <p
            className={`${mobileStatsOpen ? "block" : "hidden lg:block"} text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed`}
          >
            Real photos, voice notes, carpool seats, and local wins shared by families near you. One
            practical idea or word of encouragement sparks the next street to join in.
          </p>

          <div className="flex flex-wrap items-center gap-2 lg:gap-2.5 mt-2.5 lg:mt-4">
            <button
              type="button"
              onClick={onToggleJoinWave}
              aria-pressed={hasJoinedWave}
              className={`inline-flex items-center justify-center gap-1.5 lg:gap-2 px-3.5 lg:px-4 py-2 lg:py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors min-h-[44px] ${
                hasJoinedWave
                  ? "bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white"
                  : "bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white"
              }`}
            >
              {hasJoinedWave ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Users size={15} aria-hidden="true" />
              )}
              <span>{hasJoinedWave ? "Joined Wave" : "Count My Family In"}</span>
            </button>

            <button
              type="button"
              onClick={handleInviteNeighbor}
              className="inline-flex items-center justify-center gap-1.5 lg:gap-2 px-3.5 lg:px-4 py-2 lg:py-2.5 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition-colors min-h-[44px]"
            >
              {copiedLink ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Share2 size={15} aria-hidden="true" />
              )}
              <span>{copiedLink ? "Link Copied!" : "Invite a Neighbor"}</span>
            </button>
          </div>

          {hasJoinedWave && (
            <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300 mt-2">
              Welcome to the circle! Share a photo, voice note, or small street win below.
            </p>
          )}
        </div>

        <div
          className={`${mobileStatsOpen ? "grid" : "hidden lg:grid"} grid-cols-3 gap-4 sm:gap-6 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[var(--border-color)] lg:pl-6`}
        >
          <div>
            <span className="text-xs text-[var(--text-muted)] block">Families joined</span>
            <span className="text-lg sm:text-2xl font-extrabold tabular-nums whitespace-nowrap text-[var(--text-primary)]">
              {totalFamilies.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-muted)] block">Weekly CO₂ saved</span>
            <span className="text-lg sm:text-2xl font-extrabold tabular-nums whitespace-nowrap text-emerald-800 dark:text-emerald-300">
              {totalCo2Saved.toLocaleString()} kg
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-muted)] block">Cheers shared</span>
            <span className="text-lg sm:text-2xl font-extrabold tabular-nums whitespace-nowrap text-[var(--brand-link)]">
              {totalCheers.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Neighborhood Weekly Milestone Bar */}
      <div
        className={`${mobileStatsOpen ? "block" : "hidden lg:block"} mt-4 lg:mt-5 pt-3.5 lg:pt-4 border-t border-[var(--border-color)]`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold mb-1.5">
          <span className="text-[var(--text-secondary)]">
            {remainingKg > 0
              ? `${remainingKg.toLocaleString()} kg CO₂ left to reach this week's neighborhood milestone (${goalPct}%)`
              : "Weekly neighborhood milestone reached! Keep inspiring your neighbors."}
          </span>
          <span className="tabular-nums text-[var(--text-primary)]">
            {totalCo2Saved.toLocaleString()} / {dynamicTargetKg.toLocaleString()} kg CO₂
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full glass-subtile overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--brand-blue-600)] dark:bg-[var(--brand-sky-400)] transition-all duration-300"
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}
