"use client";

import React, { useState } from "react";
import { Lock, UserPlus, LogIn } from "lucide-react";
import {
  AuthSessionResponse,
  authenticateWithGoogleToken,
  loginManualAccount,
  registerManualAccount,
} from "../../lib/api-client";
import { isFirebaseConfigured, signInWithGooglePopup } from "../../lib/firebase";

interface CommunityAuthCardProps {
  onAuthenticated: (session: AuthSessionResponse) => void;
}

export const CommunityAuthCard: React.FC<CommunityAuthCardProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<"register" | "login">("register");
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [area, setArea] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [identifier, setIdentifier] = useState("");

  const [busyGoogle, setBusyGoogle] = useState(false);
  const [busyManual, setBusyManual] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const firebaseReady = isFirebaseConfigured();

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setBusyGoogle(true);
    try {
      const googleRes = await signInWithGooglePopup();
      const session = await authenticateWithGoogleToken(
        googleRes.idToken,
        area.trim() || "Local Area"
      );
      onAuthenticated(session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Google sign-in failed. Please try again or create a manual account."
      );
    } finally {
      setBusyGoogle(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusyManual(true);
    try {
      if (mode === "register") {
        if (!displayName.trim() || !handle.trim() || !password) {
          throw new Error("Please fill in your name, @handle, and a password (6+ characters).");
        }
        const session = await registerManualAccount({
          display_name: displayName.trim(),
          handle: handle.trim(),
          area: area.trim() || "Local Area",
          email: email.trim() || undefined,
          password,
        });
        onAuthenticated(session);
      } else {
        if (!identifier.trim() || !password) {
          throw new Error("Enter your @handle (or email) and password.");
        }
        const session = await loginManualAccount({
          identifier: identifier.trim(),
          password,
        });
        onAuthenticated(session);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusyManual(false);
    }
  };

  return (
    <section aria-labelledby="auth-card-heading" className="glass-card rounded-2xl p-5 sm:p-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Google Sign-In Option & Why Join */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--brand-link)]">
            <Lock size={14} aria-hidden="true" />
            <span>Neighbor Account Access</span>
          </div>

          <h2
            id="auth-card-heading"
            className="text-lg sm:text-xl font-bold text-[var(--text-primary)]"
          >
            Create or Sign In to Unlock Your Clean Air Profile
          </h2>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Every update on the Neighborhood Wall carries a verified neighbor profile. Join in
            seconds to post photos or voice notes, track your GitHub-style clean-air contribution
            chart, and share your impact card on WhatsApp.
          </p>

          <div className="pt-1 space-y-2">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={busyGoogle || busyManual}
              className="w-full inline-flex items-center justify-center gap-2.5 bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/70 dark:hover:bg-white/15 text-[var(--text-primary)] font-semibold px-4 rounded-xl text-sm transition-colors min-h-[44px] disabled:opacity-60"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{busyGoogle ? "Connecting Google..." : "Continue with Google"}</span>
            </button>

            {!firebaseReady && (
              <p className="text-xs text-[var(--text-muted)]">
                Google Sign-In activates automatically once Firebase credentials are added in{" "}
                <code className="font-mono">frontend/.env.local</code>. Manual credentials work
                immediately!
              </p>
            )}
          </div>
        </div>

        {/* Right: Manual Create Account / Sign In Form */}
        <div className="lg:col-span-7 lg:border-l lg:border-[var(--border-color)] lg:pl-6">
          <div
            className="flex gap-2 mb-3 border-b border-[var(--border-color)] pb-2.5"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => {
                setMode("register");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                mode === "register"
                  ? "bg-[var(--brand-blue-600)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15"
              }`}
            >
              <UserPlus size={14} aria-hidden="true" />
              <span>Create Account</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                mode === "login"
                  ? "bg-[var(--brand-blue-600)] text-white"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15"
              }`}
            >
              <LogIn size={14} aria-hidden="true" />
              <span>Sign In</span>
            </button>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            {mode === "register" ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Full name (e.g. Aarav Mehta)"
                    aria-label="Full name"
                    maxLength={40}
                    required
                    suppressHydrationWarning
                    className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                  />
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    placeholder="Handle (e.g. aarav_14)"
                    aria-label="Username handle"
                    maxLength={24}
                    required
                    suppressHydrationWarning
                    className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="Neighborhood / Sector"
                    aria-label="Neighborhood area"
                    maxLength={50}
                    suppressHydrationWarning
                    className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email (optional)"
                    aria-label="Email address optional"
                    maxLength={120}
                    suppressHydrationWarning
                    className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                  />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password (6+ characters)"
                  aria-label="Password"
                  minLength={6}
                  required
                  suppressHydrationWarning
                  className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                />
              </>
            ) : (
              <>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Your @handle or email"
                  aria-label="Username handle or email"
                  required
                  suppressHydrationWarning
                  className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  aria-label="Password"
                  required
                  suppressHydrationWarning
                  className="w-full bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                />
              </>
            )}

            <button
              type="submit"
              disabled={busyManual || busyGoogle}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white font-semibold px-5 rounded-xl text-sm transition-colors min-h-[44px] disabled:opacity-50"
            >
              {mode === "register" ? (
                <>
                  <UserPlus size={15} aria-hidden="true" />
                  <span>{busyManual ? "Creating Account..." : "Create Neighbor Account"}</span>
                </>
              ) : (
                <>
                  <LogIn size={15} aria-hidden="true" />
                  <span>{busyManual ? "Signing In..." : "Sign In"}</span>
                </>
              )}
            </button>

            {errorMsg && (
              <p
                role="alert"
                className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] pt-1"
              >
                {errorMsg}
              </p>
            )}
          </form>
        </div>
      </div>
    </section>
  );
};
