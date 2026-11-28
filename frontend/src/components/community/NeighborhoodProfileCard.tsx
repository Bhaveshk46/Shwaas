"use client";

import React, { useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  Edit3,
  Flame,
  LogOut,
  RefreshCw,
  Share2,
} from "lucide-react";
import {
  ContributionSummary,
  NeighborUser,
  generatePersonalizedImpactQuote,
  recordDailyCheckin,
  resolveBackendMediaUrl,
  updateMyProfile,
  uploadProfileAvatar,
} from "../../lib/api-client";
import { CLEAN_AIR_QUOTES, generateImpactCardPng } from "./impactCardCanvas";

export const CARTOON_AVATARS = [
  { id: "cartoon-1", label: "Sky Cloud", url: "/avatars/cartoon-1.svg" },
  { id: "cartoon-2", label: "Breezy Sprout", url: "/avatars/cartoon-2.svg" },
  { id: "cartoon-3", label: "Sunrise Panda", url: "/avatars/cartoon-3.svg" },
  { id: "cartoon-4", label: "Eco Fox", url: "/avatars/cartoon-4.svg" },
  { id: "cartoon-5", label: "Aero Cat", url: "/avatars/cartoon-5.svg" },
  { id: "cartoon-6", label: "Wind Bird", url: "/avatars/cartoon-6.svg" },
];

interface NeighborhoodProfileCardProps {
  user: NeighborUser;
  contributions: ContributionSummary;
  onUserUpdated: (user: NeighborUser, contributions: ContributionSummary) => void;
  onLogout: () => Promise<void>;
}

const HEATMAP_CLASSES: Record<number, string> = {
  0: "bg-[var(--bg-surface-subtle)] border border-[var(--border-color)]",
  1: "bg-[#7DD3FC] dark:bg-[#0284C7]/60",
  2: "bg-[#45B4ED] dark:bg-[#0284C7]",
  3: "bg-[#0769B5] dark:bg-[#38BDF8]",
  4: "bg-[#15803D] dark:bg-[#22C55E]",
};

export const NeighborhoodProfileCard: React.FC<NeighborhoodProfileCardProps> = ({
  user,
  contributions,
  onUserUpdated,
  onLogout,
}) => {
  const [view, setView] = useState<"profile" | "share">("profile");
  const [editing, setEditing] = useState(false);
  const [changingAvatar, setChangingAvatar] = useState(false);
  const [editName, setEditName] = useState(user.display_name);
  const [editArea, setEditArea] = useState(user.area);
  const [editBio, setEditBio] = useState(user.bio || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkedInMsg, setCheckedInMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Share Card Preview states
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [renderingCard, setRenderingCard] = useState(false);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const avatarSrc = resolveBackendMediaUrl(user.avatar_url || "/avatars/cartoon-1.svg");

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMsg(null);
    try {
      const updated = await updateMyProfile({
        display_name: editName.trim() || user.display_name,
        area: editArea.trim() || "Local Area",
        bio: editBio.trim(),
      });
      onUserUpdated(updated.user, updated.contributions);
      setEditing(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSelectCartoonAvatar = async (url: string) => {
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const res = await updateMyProfile({ avatar_url: url });
      onUserUpdated(res.user, res.contributions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not switch avatar.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg(null);
    try {
      const res = await uploadProfileAvatar(file);
      onUserUpdated(res.user, res.contributions);
      setChangingAvatar(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not upload profile photo.");
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleDailyCheckin = async () => {
    setCheckingIn(true);
    setErrorMsg(null);
    try {
      const res = await recordDailyCheckin();
      onUserUpdated(res.user, res.contributions);
      setCheckedInMsg(
        res.credited ? "Daily check-in logged! Streak updated." : "Already checked in today!"
      );
      window.setTimeout(() => setCheckedInMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Check-in failed.");
    } finally {
      setCheckingIn(false);
    }
  };

  const renderCardWithQuote = async (quoteText: string) => {
    setRenderingCard(true);
    setShareNote(null);
    try {
      const { blob, dataUrl } = await generateImpactCardPng(user, contributions, quoteText);
      setCardBlob(blob);
      setCardPreviewUrl(dataUrl);
    } catch (err) {
      setShareNote(err instanceof Error ? err.message : "Could not generate impact image.");
    } finally {
      setRenderingCard(false);
    }
  };

  const fetchOrFallbackQuote = async (fallbackIndex: number): Promise<string> => {
    try {
      const aiRes = await generatePersonalizedImpactQuote();
      if (aiRes?.quote) return aiRes.quote;
    } catch {
      // Fallback gracefully when offline
    }
    return CLEAN_AIR_QUOTES[fallbackIndex % CLEAN_AIR_QUOTES.length];
  };

  const openShareView = async () => {
    setView("share");
    setRenderingCard(true);
    const quoteText = await fetchOrFallbackQuote(quoteIdx);
    await renderCardWithQuote(quoteText);
  };

  const handleCycleQuote = async () => {
    const nextIdx = (quoteIdx + 1) % CLEAN_AIR_QUOTES.length;
    setQuoteIdx(nextIdx);
    setRenderingCard(true);
    const quoteText = await fetchOrFallbackQuote(nextIdx);
    await renderCardWithQuote(quoteText);
  };

  const handleDownloadCard = () => {
    if (!cardPreviewUrl) return;
    const link = document.createElement("a");
    link.href = cardPreviewUrl;
    link.download = `shwaas-${user.handle}-impact.png`;
    link.click();
    setShareNote("PNG card downloaded! Ready to share anywhere.");
  };

  const handleNativeOrSocialShare = async () => {
    if (!cardBlob) return;
    const shareText = `My ${contributions.current_streak}-day clean-air streak on Shwaas (${contributions.co2_saved_kg} kg CO₂ saved in ${user.area})! Join our neighborhood circle: ${typeof window !== "undefined" ? window.location.href : ""}`;
    const pngFile = new File([cardBlob], `shwaas-${user.handle}-impact.png`, {
      type: "image/png",
    });

    if (
      typeof navigator !== "undefined" &&
      navigator.share &&
      navigator.canShare?.({ files: [pngFile] })
    ) {
      try {
        await navigator.share({
          title: `${user.display_name}'s Shwaas Clean Air Card`,
          text: shareText,
          files: [pngFile],
        });
        setShareNote("Shared successfully!");
        return;
      } catch {
        // Fallback to download
      }
    }

    handleDownloadCard();
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(
      `Check out my ${contributions.current_streak}-day Clean Air Contribution Card on Shwaas (${contributions.total_actions} contributions, ${contributions.co2_saved_kg} kg CO₂ saved in ${user.area})! Join us: ${typeof window !== "undefined" ? window.location.href : ""}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  };

  if (view === "share") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setView("profile")}
              className="inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[44px]"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back to Profile</span>
            </button>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                Your Shareable Clean Air Card
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Download PNG or share straight to WhatsApp &amp; social media
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl overflow-hidden bg-[#00153C] aspect-[16/9] flex items-center justify-center">
          {renderingCard || !cardPreviewUrl ? (
            <p className="text-sm text-slate-300">Generating your PNG card...</p>
          ) : (
            <img
              src={cardPreviewUrl}
              alt="Preview of your shareable Shwaas Clean Air Impact Card"
              className="w-full h-full object-contain block"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCycleQuote}
            disabled={renderingCard}
            className="inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[44px]"
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={renderingCard ? "animate-spin" : ""}
            />
            <span>New AI Quote</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCard}
              disabled={!cardPreviewUrl || renderingCard}
              className="inline-flex items-center gap-1.5 px-4 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[44px]"
            >
              <Download size={14} aria-hidden="true" />
              <span>Download PNG</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[44px]"
            >
              <Check size={14} aria-hidden="true" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleNativeOrSocialShare}
              disabled={!cardBlob || renderingCard}
              className="inline-flex items-center gap-1.5 px-4 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-xs font-semibold min-h-[44px]"
            >
              <Share2 size={14} aria-hidden="true" />
              <span>Share Image</span>
            </button>
          </div>
        </div>

        {shareNote && <p className="text-xs font-medium text-[var(--brand-link)]">{shareNote}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 pr-10">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <img
              src={avatarSrc || "/avatars/cartoon-1.svg"}
              alt={`${user.display_name} profile`}
              className="w-16 h-16 rounded-2xl object-cover"
            />
            <button
              type="button"
              onClick={() => setChangingAvatar((prev) => !prev)}
              aria-label="Change profile photo"
              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[var(--brand-blue-600)] text-white flex items-center justify-center hover:bg-[var(--brand-navy-700)] transition-colors"
              style={{ minHeight: "28px" }}
            >
              <Camera size={13} aria-hidden="true" />
            </button>
          </div>

          <div className="min-w-0">
            <h2
              id="my-profile-heading"
              className="text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate"
            >
              {user.display_name}
            </h2>
            <p className="text-xs font-medium text-[var(--brand-link)] truncate">
              @{user.handle} &middot; {user.area}
            </p>
            {user.bio && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">{user.bio}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setChangingAvatar((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[44px]"
          >
            <Camera size={13} aria-hidden="true" />
            <span>Change Photo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditName(user.display_name);
              setEditArea(user.area);
              setEditBio(user.bio || "");
              setEditing((prev) => !prev);
            }}
            aria-label="Edit profile"
            className="inline-flex items-center gap-1 px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[44px]"
          >
            <Edit3 size={13} aria-hidden="true" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className="inline-flex items-center gap-1 px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-secondary)] min-h-[44px]"
          >
            <LogOut size={13} aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Cartoon Avatar Picker + Custom Photo Upload */}
      {changingAvatar && (
        <div className="pt-3 border-t border-[var(--border-color)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Pick a Cartoon Neighbor Avatar or Upload Your Photo
            </span>
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[38px]"
            >
              <Camera size={13} aria-hidden="true" />
              <span>{uploadingAvatar ? "Updating..." : "Upload Custom Photo"}</span>
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarSelected}
              className="hidden"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {CARTOON_AVATARS.map((item) => {
              const selected = user.avatar_url === item.url;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCartoonAvatar(item.url)}
                  disabled={uploadingAvatar}
                  aria-label={`Select ${item.label} avatar`}
                  aria-pressed={selected}
                  className={`p-1 rounded-2xl transition-all ${
                    selected
                      ? "ring-2 ring-[var(--brand-blue-600)] scale-105"
                      : "opacity-85 hover:opacity-100"
                  }`}
                >
                  <img
                    src={item.url}
                    alt={item.label}
                    className="w-12 h-12 rounded-xl object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-2 pt-3 border-t border-[var(--border-color)]"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Display name"
              aria-label="Edit display name"
              maxLength={40}
              suppressHydrationWarning
              className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] min-h-[44px]"
            />
            <input
              type="text"
              value={editArea}
              onChange={(e) => setEditArea(e.target.value)}
              placeholder="Neighborhood / Sector"
              aria-label="Edit neighborhood area"
              maxLength={50}
              suppressHydrationWarning
              className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] min-h-[44px]"
            />
          </div>
          <input
            type="text"
            value={editBio}
            onChange={(e) => setEditBio(e.target.value)}
            placeholder="Short clean-air motto"
            aria-label="Edit bio"
            maxLength={160}
            suppressHydrationWarning
            className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] min-h-[44px]"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-xs font-semibold min-h-[44px]"
            >
              {savingProfile ? "Saving..." : "Save Profile"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)] min-h-[44px]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Profile Impact Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--border-color)]">
        <div>
          <span className="text-xs text-[var(--text-muted)] block">Streak</span>
          <span className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {contributions.current_streak}d
          </span>
        </div>
        <div>
          <span className="text-xs text-[var(--text-muted)] block">Active days</span>
          <span className="text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {contributions.active_days}
          </span>
        </div>
        <div>
          <span className="text-xs text-[var(--text-muted)] block">Actions</span>
          <span className="text-lg font-extrabold tabular-nums text-[var(--brand-link)]">
            {contributions.total_actions}
          </span>
        </div>
        <div>
          <span className="text-xs text-[var(--text-muted)] block">Your CO₂</span>
          <span className="text-lg font-extrabold tabular-nums text-emerald-800 dark:text-emerald-300">
            {contributions.co2_saved_kg} kg
          </span>
        </div>
      </div>

      {/* 12-Week GitHub-Style Contribution Chart */}
      <div className="pt-2 border-t border-[var(--border-color)]">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              12-Week Clean Air Contributions
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Posts, cheers, street waves &amp; daily check-ins fill your streak grid
            </p>
          </div>
          <span className="text-xs font-semibold text-[var(--brand-link)] shrink-0">
            Best: {contributions.best_streak}d
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex items-start gap-2">
            <div className="grid grid-rows-7 gap-1.5 text-xs font-medium text-[var(--text-muted)] pr-1 select-none leading-none">
              <span className="h-3.5" />
              <span className="h-3.5 flex items-center">M</span>
              <span className="h-3.5" />
              <span className="h-3.5 flex items-center">W</span>
              <span className="h-3.5" />
              <span className="h-3.5 flex items-center">F</span>
              <span className="h-3.5" />
            </div>

            <div
              data-testid="contribution-heatmap"
              className="grid grid-flow-col grid-rows-7 gap-1.5"
              role="img"
              aria-label={`${contributions.weeks}-week contribution heatmap showing ${contributions.active_days} active days and ${contributions.total_actions} contributions`}
            >
              {contributions.grid.map((day) => (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.count} ${day.count === 1 ? "action" : "actions"} (${day.co2_kg} kg CO₂)`}
                  className={`w-3.5 h-3.5 rounded-[4px] ${HEATMAP_CLASSES[day.level] || HEATMAP_CLASSES[0]}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>
            {contributions.posts_count} posts &middot; {contributions.cheers_received} cheers
            received
          </span>
          <div className="flex items-center gap-1">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span
                key={lvl}
                className={`w-3 h-3 rounded-[3px] inline-block ${HEATMAP_CLASSES[lvl]}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--border-color)]">
        <button
          type="button"
          onClick={handleDailyCheckin}
          disabled={checkingIn}
          className="inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-xs font-semibold text-[var(--text-primary)] min-h-[44px] transition-colors disabled:opacity-60"
        >
          <Flame size={14} aria-hidden="true" />
          <span>{checkingIn ? "Logging..." : "Log Daily Check-In"}</span>
        </button>

        <button
          type="button"
          onClick={openShareView}
          className="inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-xs sm:text-sm font-semibold min-h-[44px] transition-colors"
        >
          <Share2 size={15} aria-hidden="true" />
          <span>Share Impact Card</span>
        </button>
      </div>

      {checkedInMsg && (
        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {checkedInMsg}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
          {errorMsg}
        </p>
      )}
    </div>
  );
};
