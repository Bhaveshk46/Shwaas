"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CALM_EASE } from "../../lib/motion";
import { Heart, ImagePlus, Mic, Plus, Send, Square, X } from "lucide-react";
import {
  CommunityMediaType,
  CommunityTag,
  NeighborhoodPost,
  STARTER_PROMPTS,
  formatRelativeTime,
} from "./communityData";
import { NeighborUser, resolveBackendMediaUrl } from "../../lib/api-client";

export interface CreatePostPayload {
  author: string;
  area: string;
  tag: CommunityTag;
  message: string;
  file?: File | null;
  mediaKind?: CommunityMediaType | null;
}

interface NeighborhoodPulseProps {
  posts: NeighborhoodPost[];
  onAddPost: (payload: CreatePostPayload) => Promise<void>;
  onLikePost: (postId: string) => Promise<void>;
  likedPostIds: string[];
  currentUser?: NeighborUser | null;
  onRequestAuth?: () => void;
  isLoading?: boolean;
  isSyncing?: boolean;
}

const FILTER_OPTIONS: Array<"All" | CommunityTag> = [
  "All",
  "Clean Win",
  "Carpool",
  "Dust Control",
  "Home Tip",
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "N";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatRecordingDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function detectMediaKind(file: File): CommunityMediaType | null {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  const lower = file.name.toLowerCase();
  if (/\.(jpg|jpeg|png|webp|gif)$/.test(lower)) return "image";
  if (/\.(mp3|wav|ogg|m4a)$/.test(lower)) return "audio";
  if (/\.(mp4|webm|mov)$/.test(lower)) return "video";
  return null;
}

export const NeighborhoodPulse: React.FC<NeighborhoodPulseProps> = ({
  posts,
  onAddPost,
  onLikePost,
  likedPostIds,
  currentUser = null,
  onRequestAuth,
  isLoading = false,
  isSyncing = false,
}) => {
  const [author, setAuthor] = useState("");
  const [area, setArea] = useState("");
  const [message, setMessage] = useState("");
  const [tag, setTag] = useState<CommunityTag>("Clean Win");
  const [activeFilter, setActiveFilter] = useState<"All" | CommunityTag>("All");
  const [composerOpen, setComposerOpen] = useState(false);

  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedKind, setAttachedKind] = useState<CommunityMediaType | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const savedAuthor = localStorage.getItem("shwaas_community_author");
      const savedArea = localStorage.getItem("shwaas_community_area");
      if (savedAuthor) setAuthor(savedAuthor);
      if (savedArea) setArea(savedArea);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const clearAttachment = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setAttachedFile(null);
    setAttachedKind(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const attachSelectedFile = (file: File, kindHint?: CommunityMediaType | null) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg("Attached file must be under 10 MB.");
      return;
    }
    const kind = kindHint || detectMediaKind(file);
    if (!kind) {
      setErrorMsg("Unsupported file type. Use JPG, PNG, MP4, WEBM, MP3, WAV, OGG, or M4A.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setErrorMsg(null);
    setAttachedFile(file);
    setAttachedKind(kind);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) attachSelectedFile(file);
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorMsg(
        "Voice recording is not supported in this browser. Attach an audio file instead."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || preferredMime || "audio/webm";
        const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const voiceFile = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mimeType });

        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;

        if (voiceFile.size > 0) {
          attachSelectedFile(voiceFile, "audio");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingSec(0);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => {
          if (prev >= 119) {
            stopRecording();
            return 120;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg(
        "Microphone access was blocked. Allow microphone permission to record voice notes."
      );
    }
  };

  const applyStarterPrompt = (starterTag: CommunityTag, template: string) => {
    setTag(starterTag);
    setMessage(template);
    setErrorMsg(null);
    messageInputRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isRecording) return;
    if (!message.trim() && !attachedFile) {
      setErrorMsg("Write a short note or attach a photo, video, or voice message.");
      return;
    }

    const cleanAuthor = currentUser?.display_name || author.trim() || "Neighbor";
    const cleanArea = currentUser?.area || area.trim() || "Local Area";

    try {
      localStorage.setItem("shwaas_community_author", author.trim());
      localStorage.setItem("shwaas_community_area", area.trim());
    } catch {
      // Ignore storage errors
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onAddPost({
        author: cleanAuthor,
        area: cleanArea,
        tag,
        message: message.trim(),
        file: attachedFile,
        mediaKind: attachedKind,
      });
      setMessage("");
      clearAttachment();
      setComposerOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not share update. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredPosts =
    activeFilter === "All" ? posts : posts.filter((p) => p.tag === activeFilter);
  const likedSet = new Set(likedPostIds);

  return (
    <div className="glass-card rounded-2xl p-5 flex flex-col justify-between h-full">
      {/* Header + "+" Composer Toggle Button */}
      <div>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              Neighborhood Wall
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {posts.length} shared updates{" "}
              {isSyncing ? "· Syncing..." : "· Stories, photos & voices"}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequestAuth?.();
                return;
              }
              setComposerOpen((prev) => !prev);
            }}
            aria-expanded={currentUser ? composerOpen : undefined}
            aria-label={composerOpen && currentUser ? "Close post composer" : "Add community post"}
            className={`w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
              composerOpen && currentUser
                ? "bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15"
                : "bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white"
            }`}
          >
            {composerOpen && currentUser ? (
              <X size={18} aria-hidden="true" />
            ) : (
              <Plus size={20} aria-hidden="true" />
            )}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {currentUser && composerOpen && (
            <motion.form
              key="wall-composer"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: CALM_EASE }}
              onSubmit={handleSubmit}
              className="pb-4 mb-3 border-b border-[var(--border-color)]"
            >
              {/* Verified Poster Identity Line */}
              <div className="flex items-center justify-between gap-2 mb-2.5 text-xs text-[var(--text-secondary)]">
                <span>
                  Posting as{" "}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {currentUser.display_name}
                  </strong>{" "}
                  (@{currentUser.handle}) &middot; {currentUser.area}
                </span>
              </div>

              {/* 1-Tap Conversation Starter Hooks */}
              <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                <span className="text-xs font-medium text-[var(--text-muted)] mr-1">
                  Quick start:
                </span>
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => applyStarterPrompt(starter.tag, starter.template)}
                    className="text-xs font-semibold px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-[var(--text-primary)] transition-colors min-h-[40px] lg:min-h-[34px]"
                  >
                    {starter.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  ref={messageInputRef}
                  type="text"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Encourage neighbors with a win, carpool seat, or tip..."
                  aria-label="Share a neighborhood update"
                  maxLength={350}
                  suppressHydrationWarning
                  className="flex-1 bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[#475569] dark:placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[var(--brand-blue-600)] min-h-[44px]"
                />
                <select
                  value={tag}
                  onChange={(e) => setTag(e.target.value as CommunityTag)}
                  aria-label="Update category"
                  suppressHydrationWarning
                  className="bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:outline-none min-h-[44px]"
                >
                  <option value="Clean Win">Clean Win</option>
                  <option value="Carpool">Carpool</option>
                  <option value="Dust Control">Dust Control</option>
                  <option value="Home Tip">Home Tip</option>
                </select>
              </div>

              {attachedFile && (
                <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-surface-subtle)]">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {attachedKind === "image" && previewUrl && (
                      <img
                        src={previewUrl}
                        alt="Selected preview"
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                    )}
                    {attachedKind === "audio" && previewUrl ? (
                      <audio src={previewUrl} controls className="w-full h-9" />
                    ) : (
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {attachedFile.name}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={clearAttachment}
                    aria-label="Remove attachment"
                    className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15 shrink-0"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime,audio/*"
                onChange={handleFileChange}
                aria-label="Attach photo, video, or audio file"
                className="hidden"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={submitting || isRecording}
                    className="inline-flex items-center gap-1.5 bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-[var(--text-primary)] text-xs font-medium px-3 rounded-xl min-h-[44px] transition-colors disabled:opacity-50"
                  >
                    <ImagePlus size={15} aria-hidden="true" />
                    <span>Photo / Video</span>
                  </button>

                  <button
                    type="button"
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={submitting}
                    aria-pressed={isRecording}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 rounded-xl min-h-[44px] transition-colors disabled:opacity-50 ${
                      isRecording
                        ? "bg-[#B91C1C] text-white"
                        : "bg-[var(--bg-surface-subtle)] border border-[var(--border-color)] hover:bg-white/60 dark:hover:bg-white/15 text-[var(--text-primary)]"
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square size={14} aria-hidden="true" />
                        <span>Stop ({formatRecordingDuration(recordingSec)})</span>
                      </>
                    ) : (
                      <>
                        <Mic size={15} aria-hidden="true" />
                        <span>Voice Note</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting || isRecording || (!message.trim() && !attachedFile)}
                  className="inline-flex items-center justify-center gap-1.5 bg-[var(--brand-blue-600)] hover:bg-[var(--brand-navy-700)] text-white font-semibold px-4 rounded-xl text-sm transition-colors disabled:opacity-50 min-h-[44px] shrink-0"
                >
                  <Send size={14} aria-hidden="true" />
                  <span>{submitting ? "Sharing..." : "Share Update"}</span>
                </button>
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5] mt-2"
                >
                  {errorMsg}
                </p>
              )}
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {/* Filter Bar + Internal Scrollable Shared Feed */}
      <div className="flex-1 flex flex-col min-h-0">
        <div
          className="flex flex-wrap gap-1.5 pb-2.5 border-b border-[var(--border-color)]"
          role="tablist"
          aria-label="Filter community posts"
        >
          {FILTER_OPTIONS.map((option) => {
            const selected = activeFilter === option;
            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveFilter(option)}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                  selected
                    ? "bg-[var(--brand-blue-600)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15"
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>

        <div
          data-testid="community-scroll-feed"
          className="mt-2 max-h-[440px] lg:max-h-[480px] overflow-y-auto pr-2 glass-scroll"
        >
          {isLoading && posts.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-8 text-center">
              Loading neighborhood stories...
            </p>
          ) : filteredPosts.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-8 text-center">
              {activeFilter === "All"
                ? "No neighborhood updates yet. Tap + above to share the first real tip, photo, or voice note!"
                : `No updates in ${activeFilter} yet. Tap + above to share the first one!`}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-color)]">
              {filteredPosts.map((post) => {
                const mediaSrc = resolveBackendMediaUrl(post.media_url);
                const postAvatarSrc = resolveBackendMediaUrl(post.avatar_url);
                const likes = post.likes ?? 0;
                const alreadyLiked = likedSet.has(post.id);

                return (
                  <li key={post.id} className="py-3.5 first:pt-2 last:pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {postAvatarSrc ? (
                          <img
                            src={postAvatarSrc}
                            alt=""
                            aria-hidden="true"
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="w-7 h-7 rounded-full bg-[var(--brand-blue-600)]/12 text-[var(--brand-link)] text-xs font-bold flex items-center justify-center shrink-0"
                          >
                            {getInitials(post.author)}
                          </span>
                        )}
                        <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                          <strong className="font-semibold">{post.author}</strong> &middot;{" "}
                          {post.area}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[var(--brand-link)] shrink-0">
                        {post.tag}
                      </span>
                    </div>

                    <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed break-words">
                      {post.message}
                    </p>

                    {mediaSrc && post.media_type === "image" && (
                      <div className="mt-2.5">
                        <img
                          src={mediaSrc}
                          alt={`Photo shared by ${post.author}`}
                          loading="lazy"
                          className="max-h-56 w-auto max-w-full rounded-xl object-cover"
                        />
                      </div>
                    )}

                    {mediaSrc && post.media_type === "video" && (
                      <div className="mt-2.5">
                        <video
                          src={mediaSrc}
                          controls
                          preload="metadata"
                          playsInline
                          className="max-h-56 w-full rounded-xl bg-black/80"
                        />
                      </div>
                    )}

                    {mediaSrc && post.media_type === "audio" && (
                      <div className="mt-2.5">
                        <audio
                          src={mediaSrc}
                          controls
                          preload="metadata"
                          aria-label={`Voice note from ${post.author}`}
                          className="w-full h-10"
                        />
                        {post.transcript && (
                          <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                            <span className="font-semibold text-[var(--brand-link)]">
                              Transcript:
                            </span>{" "}
                            {post.transcript}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--text-muted)]">
                        {formatRelativeTime(post.created_at, post.timeAgo)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onLikePost(post.id)}
                        disabled={alreadyLiked}
                        aria-pressed={alreadyLiked}
                        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-medium transition-colors ${
                          alreadyLiked
                            ? "text-[var(--brand-link)] bg-[var(--brand-blue-600)]/12 cursor-default"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/60 dark:hover:bg-white/15"
                        }`}
                      >
                        <Heart size={13} aria-hidden="true" />
                        <span>
                          {alreadyLiked ? "Cheered" : "Cheer"}
                          {likes > 0 ? ` (${likes})` : ""}
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
