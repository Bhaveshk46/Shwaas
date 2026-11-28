"use client";

import React, { useState } from "react";
import { Award, Check, ChevronDown, Heart } from "lucide-react";
import { COMMUNITY_ACTIONS, NeighborhoodPost } from "./communityData";

interface NeighborhoodSpotlightProps {
  posts: NeighborhoodPost[];
  selectedIds: string[];
  likedPostIds: string[];
  onToggleAction: (actionId: string) => void;
  onLikePost: (postId: string) => Promise<void>;
}

export const NeighborhoodSpotlight: React.FC<NeighborhoodSpotlightProps> = ({
  posts,
  selectedIds,
  likedPostIds,
  onToggleAction,
  onLikePost,
}) => {
  const [wavesOpenMobile, setWavesOpenMobile] = useState(false);

  const topPost =
    posts.length > 0 ? [...posts].sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0))[0] : null;

  const topPostLiked = topPost ? likedPostIds.includes(topPost.id) : false;

  return (
    <aside className="glass-card rounded-2xl p-5 flex flex-col">
      {/* Top Encouraged Community Story */}
      <div>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-link)]">
          <Award size={15} aria-hidden="true" />
          <span>Neighbor Spotlight</span>
        </div>

        {topPost ? (
          <div className="mt-3">
            <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
              &ldquo;{topPost.message}&rdquo;
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-secondary)] truncate">
                <strong className="font-semibold text-[var(--text-primary)]">
                  {topPost.author}
                </strong>{" "}
                &middot; {topPost.area}
              </span>
              <span className="text-xs font-semibold text-[var(--brand-link)] shrink-0">
                {topPost.tag}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-muted)]">
                {(topPost.likes ?? 0).toLocaleString()} neighbors cheered this
              </span>
              <button
                type="button"
                onClick={() => onLikePost(topPost.id)}
                disabled={topPostLiked}
                aria-pressed={topPostLiked}
                className={`inline-flex items-center gap-1.5 min-h-[40px] lg:min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                  topPostLiked
                    ? "text-[var(--brand-link)] bg-[var(--brand-blue-600)]/12 cursor-default"
                    : "bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-[var(--text-primary)]"
                }`}
              >
                <Heart size={14} aria-hidden="true" />
                <span>{topPostLiked ? "Cheered" : "Send Cheer"}</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-muted)] mt-2.5">
            Share the first neighborhood update to be featured here!
          </p>
        )}
      </div>

      {/* Shared Neighborhood Collective Waves */}
      <div className="mt-5 pt-5 border-t border-[var(--border-color)]">
        <button
          type="button"
          onClick={() => setWavesOpenMobile((prev) => !prev)}
          aria-expanded={wavesOpenMobile}
          className="lg:hidden w-full flex items-center justify-between text-left min-h-[44px]"
        >
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Weekly Street Waves
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {selectedIds.length} joined &middot; Tap to{" "}
              {wavesOpenMobile ? "hide" : "add your street"}
            </p>
          </div>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={`text-[var(--text-secondary)] transition-transform duration-200 ${
              wavesOpenMobile ? "rotate-180" : ""
            }`}
          />
        </button>

        <div className="hidden lg:flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Weekly Street Waves
          </h3>
          {selectedIds.length > 0 && (
            <span className="text-xs font-bold text-[var(--brand-link)]">
              {selectedIds.length} active
            </span>
          )}
        </div>

        <div className={wavesOpenMobile ? "block mt-2 lg:mt-0" : "hidden lg:block"}>
          <p className="text-xs text-[var(--text-muted)] mb-2">
            Tap a neighborhood wave below to add your household to the weekly tally:
          </p>
          <div className="divide-y divide-[var(--border-color)]">
            {COMMUNITY_ACTIONS.map((action) => {
              const checked = selectedIds.includes(action.id);
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => onToggleAction(action.id)}
                  aria-pressed={checked}
                  className="w-full py-3 flex items-start gap-3 text-left hover:bg-white/40 dark:hover:bg-white/10 px-2 -mx-2 rounded-xl transition-colors"
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                      checked
                        ? "bg-[var(--brand-blue-600)] border-[var(--brand-blue-600)] text-white"
                        : "border-[var(--border-color)] glass-subtile"
                    }`}
                    aria-hidden="true"
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {action.title}
                      </span>
                      <span className="text-xs font-semibold text-[var(--brand-link)] shrink-0">
                        {action.impactLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                      {action.detail}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
