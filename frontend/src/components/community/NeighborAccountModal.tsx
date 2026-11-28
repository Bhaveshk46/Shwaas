"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { CALM_EASE } from "../../lib/motion";
import { useNeighborAuth } from "../../hooks/useNeighborAuth";
import { CommunityAuthCard } from "./CommunityAuthCard";
import { NeighborhoodProfileCard } from "./NeighborhoodProfileCard";

export const NeighborAccountModal: React.FC = () => {
  const {
    user,
    contributions,
    isModalOpen,
    closeModal,
    applySession,
    setUserAndContributions,
    logout,
  } = useNeighborAuth();

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;

    const getFocusable = () => {
      const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
      if (!dialog) return [];
      return Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    };

    const rafId = window.requestAnimationFrame(() => {
      const focusables = getFocusable();
      if (focusables.length > 0) {
        focusables[0].focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeModal();
        return;
      }
      if (e.key === "Tab") {
        const focusables = getFocusable();
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      prevFocused?.focus?.();
    };
  }, [isModalOpen, closeModal]);

  if (!mounted || !isModalOpen) return null;

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={user ? "My Clean Air Profile" : "Sign In or Create Account"}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: CALM_EASE }}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
      className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: CALM_EASE }}
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto glass-scroll rounded-2xl bg-[#F8FAFC]/95 dark:bg-[#07152E]/95 border border-[var(--border-color)] shadow-2xl p-5 sm:p-6"
      >
        <button
          type="button"
          onClick={closeModal}
          aria-label="Close profile modal"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] flex items-center justify-center text-[var(--text-primary)] hover:bg-white dark:hover:bg-slate-800 transition-colors"
        >
          <X size={18} aria-hidden="true" />
        </button>

        {user && contributions ? (
          <NeighborhoodProfileCard
            user={user}
            contributions={contributions}
            onUserUpdated={setUserAndContributions}
            onLogout={async () => {
              await logout();
              closeModal();
            }}
          />
        ) : (
          <CommunityAuthCard
            onAuthenticated={(session) => {
              applySession(session);
            }}
          />
        )}
      </motion.div>
    </motion.div>,
    document.body
  );
};
