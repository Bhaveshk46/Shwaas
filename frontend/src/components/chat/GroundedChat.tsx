"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { CALM_EASE } from "../../lib/motion";
import { Send, Loader2, X } from "lucide-react";
import { ShwaasIcon } from "../common/ShwaasIcon";
import { streamChatMessage } from "../../lib/api-client";
import { useI18n } from "../../hooks/useI18n";

interface GroundedChatProps {
  currentAqi: number;
  cityName: string;
  householdSummary: string;
}

interface Message {
  role: "user" | "assistant";
  content: string;
  isDisclaimer?: boolean;
}

export function GroundedChat({ currentAqi, cityName, householdSummary }: GroundedChatProps) {
  const { lang, t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `Hi! I'm your Shwaas guide for ${cityName} (AQI ${currentAqi}). Ask me about kids playing outside, masks, or keeping home air clean.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updatedGreeting = `Hi! I'm your Shwaas guide for ${cityName} (AQI ${currentAqi}). Ask me about kids playing outside, masks, or keeping home air clean.`;
    setMessages((prev) => {
      if (prev.length === 0) return [{ role: "assistant", content: updatedGreeting }];
      if (
        prev[0].role === "assistant" &&
        prev[0].content.startsWith("Hi! I'm your Shwaas guide for ")
      ) {
        if (prev[0].content === updatedGreeting) return prev;
        return [{ ...prev[0], content: updatedGreeting }, ...prev.slice(1)];
      }
      return prev;
    });
  }, [cityName, currentAqi]);

  useEffect(() => {
    if (!isOpen || !logRef.current) return;
    logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, loading, isOpen]);

  useEffect(() => {
    const updatedGreeting = `Hi! I'm your Shwaas guide for ${cityName} (AQI ${currentAqi}). Ask me about kids playing outside, masks, or keeping home air clean.`;
    setMessages((prev) => {
      if (prev.length === 0) return [{ role: "assistant", content: updatedGreeting }];
      if (
        prev[0].role === "assistant" &&
        prev[0].content.startsWith("Hi! I'm your Shwaas guide for ")
      ) {
        if (prev[0].content === updatedGreeting) return prev;
        return [{ ...prev[0], content: updatedGreeting }, ...prev.slice(1)];
      }
      return prev;
    });
  }, [cityName, currentAqi]);

  useEffect(() => {
    if (!isOpen || !logRef.current) return;
    logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const suggestedQuestions = [
    lang === "en" ? "Can kids play outside today?" : "क्या आज बच्चे बाहर खेल सकते हैं?",
    lang === "en" ? "Which mask should I wear?" : "कौन सा मास्क पहनना चाहिए?",
    lang === "en" ? "How to seal drafty windows?" : "खिड़कियों को कैसे सील करें?",
  ];

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || loading) return;

    setError(null);
    setInput("");
    const userMsg: Message = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      let streamingMsgAdded = false;
      const response = await streamChatMessage(
        text,
        currentAqi,
        cityName,
        lang,
        householdSummary,
        (partialText) => {
          streamingMsgAdded = true;
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            if (last?.role === "assistant" && copy.length > 1) {
              copy[copy.length - 1] = { ...last, content: partialText };
              return copy;
            }
            return [...copy, { role: "assistant", content: partialText }];
          });
        }
      );

      setMessages((prev) => {
        const finalMsg: Message = {
          role: "assistant",
          content: response.reply,
          isDisclaimer: response.safety_disclaimer_triggered,
        };
        if (streamingMsgAdded && prev[prev.length - 1]?.role === "assistant") {
          return [...prev.slice(0, -1), finalMsg];
        }
        return [...prev, finalMsg];
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to get AI response. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Chat Popover */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-modal="false"
            aria-labelledby="chat-heading"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.22, ease: CALM_EASE }}
            className="fixed bottom-36 right-3 sm:right-6 md:bottom-24 z-50 w-[calc(100vw-1.5rem)] sm:w-[390px] max-h-[65vh] md:max-h-[72vh] bg-white/92 dark:bg-[#07152e]/95 backdrop-blur-2xl border border-[var(--border-color)] shadow-2xl rounded-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[var(--border-color)] bg-white/70 dark:bg-white/5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-[var(--brand-blue-600)] flex items-center justify-center shrink-0 shadow-xs">
                  <ShwaasIcon className="w-6 h-6" />
                </span>
                <div>
                  <h3
                    id="chat-heading"
                    className="text-sm font-bold text-[var(--text-primary)] leading-tight"
                  >
                    {t("chat_heading")}
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)] block">
                    {cityName} • AQI {currentAqi}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat assistant"
                className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] focus:outline-none"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Suggested Chips */}
            <div className="px-4 pt-3 flex flex-wrap gap-1.5">
              {suggestedQuestions.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="min-h-[44px] text-xs px-2.5 py-1 rounded-full border border-[var(--border-color)] bg-sky-50/95 dark:bg-white/10 text-[var(--text-secondary)] hover:bg-sky-100 dark:hover:bg-white/20 hover:text-[var(--text-primary)] focus:outline-none transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Messages Stream */}
            <div
              ref={logRef}
              role="log"
              aria-live="polite"
              className="flex-1 min-h-[180px] max-h-72 overflow-y-auto space-y-3 px-4 py-3"
            >
              <AnimatePresence initial={false}>
                {messages.map((m, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: CALM_EASE }}
                    className={`flex gap-2 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${
                        m.role === "user"
                          ? "bg-[var(--brand-blue-600)] text-white"
                          : "bg-slate-100/95 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[var(--text-primary)]"
                      }`}
                    >
                      <p>{m.content}</p>
                      {m.isDisclaimer && (
                        <span className="text-[11px] text-amber-700 dark:text-amber-300 block mt-1">
                          * General guidance only, not medical advice.
                        </span>
                      )}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] p-1">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--brand-blue-600)]" />
                  <span>Thinking...</span>
                </div>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="mx-4 mb-2 p-2 rounded text-xs bg-red-100 text-red-900 border border-red-300"
              >
                {error}
              </div>
            )}

            {/* Input Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3 border-t border-[var(--border-color)] bg-white/80 dark:bg-white/5 flex gap-2"
            >
              <input
                type="text"
                suppressHydrationWarning
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t("chat_placeholder")}
                className="flex-1 px-3 py-2 rounded-xl text-sm border border-[var(--border-color)] bg-white dark:bg-[#0b1f42] text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-sky-400)]"
                aria-label="Ask follow-up question to the air assistant"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-3.5 py-2 rounded-xl bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white text-sm font-semibold flex items-center gap-1.5 focus:outline-none transition-colors"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button with friendly Shwaas companion */}
      <motion.button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.96 }}
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close Shwaas assistant" : "Open Shwaas assistant"}
        className="fixed bottom-20 right-3.5 md:bottom-6 md:right-6 z-50 inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 md:pl-2.5 md:pr-4 md:py-2 rounded-full bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white font-semibold text-xs sm:text-sm shadow-xl focus:outline-none focus:ring-2 focus:ring-[var(--brand-sky-400)] transition-colors"
      >
        {isOpen ? (
          <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
            <X className="w-4 h-4" aria-hidden="true" />
          </span>
        ) : (
          <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
            <ShwaasIcon className="w-6 h-6" />
          </span>
        )}
        <span>{isOpen ? "Close" : t("nav_chat")}</span>
      </motion.button>
    </>
  );
}
