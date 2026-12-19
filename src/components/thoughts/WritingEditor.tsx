"use client";

import { migrateStorage } from "@/lib/legacyStorage";
import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { type WritingDraft, draftMatches, DRAFT_STORAGE_KEY, readDraft, writeDraft, draftsEnabled, setDraftPreference, DRAFT_PREFERENCE_KEY } from "@/lib/writingDraft";
import { SuccessModal } from "./SuccessModal";
import { ClearDraftModal } from "./ClearDraftModal";
import { mayExpressPersonalDistress } from "@/lib/readingComfort";
import { CrisisSupportBanner } from "@/components/common/CrisisSupportBanner";
import {
  Feather,
  Send,
  Loader2,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
  RotateCcw,
  Check,
  Heart,
  X,
} from "lucide-react";

interface WritingEditorProps {
  initialCategory?: string;
  isStandalonePage?: boolean;
  className?: string;
  onSuccess?: () => void;
}

const CATEGORIES = [
  { id: "querencia", label: "Querencia Thoughts" },
  { id: "loneliness", label: "Loneliness" },
  { id: "relationships", label: "Relationships" },
  { id: "life", label: "Life" },
  { id: "personal-growth", label: "Personal Growth" },
  { id: "things-left-unsaid", label: "Things Left Unsaid" },
  { id: "hope", label: "Hope" },
];

// Generous technical safety ceiling (100,000 characters) - not displayed to users
const TECHNICAL_SAFETY_CEILING = 100000;

export function WritingEditor({
  initialCategory = "querencia",
  isStandalonePage = false,
  className = "",
  onSuccess,
}: WritingEditorProps) {
  const [content, setContent] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Draft management state
  const [isInitialized, setIsInitialized] = useState(false);
  const [saveDrafts, setSaveDrafts] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"idle" | "unavailable" | "saved">("idle");
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearedMessage, setClearedMessage] = useState<string | null>(null);

  // Success state
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [deletionToken, setDeletionToken] = useState("");
  const [isHeld, setIsHeld] = useState(false);

  // Crisis detection state
  const [crisisMessage, setCrisisMessage] = useState<string | null>(null);

  const lastDraft = useRef<WritingDraft | null>(null);
  const submissionPending = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Read the previous draft after hydration, before enabling edits.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        migrateStorage(localStorage);
        const enabled = draftsEnabled(localStorage);
        setSaveDrafts(enabled);
        if (!enabled) return;
        const draft = readDraft(localStorage);
        lastDraft.current = draft;
        if (!draft) return;
        setContent(draft.content);
        if (CATEGORIES.some(({ id }) => id === draft.category)) setCategory(draft.category);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("unavailable");
      } finally {
        setIsInitialized(true);
      }
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === DRAFT_PREFERENCE_KEY && event.newValue === "on") return;
      if (event.key !== DRAFT_STORAGE_KEY && event.key !== DRAFT_PREFERENCE_KEY && event.key !== null) return;
      // Never opt private writing back into storage from a different tab.
      setSaveDrafts(false);
      setSaveStatus("idle");
    };
    window.addEventListener("storage", onStorage);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("storage", onStorage); };
  }, []);

  function persistDraft(nextContent: string, nextCategory: string) {
    if (!saveDrafts) return true;
    try {
      if (!draftMatches(localStorage, lastDraft.current) || !draftsEnabled(localStorage)) { setSaveDrafts(false); setSaveStatus("idle"); return true; }
      writeDraft(localStorage, { content: nextContent, category: nextCategory });
      lastDraft.current = nextContent ? { content: nextContent, category: nextCategory } : null;
      setSaveStatus(nextContent === "" ? "idle" : "saved");
      return true;
    } catch {
      setSaveStatus("unavailable");
      return false;
    }
  }

  function changeDraftPreference(enabled: boolean) {
    try {
      if (readDraft(localStorage) && !draftMatches(localStorage, lastDraft.current)) {
        setSaveDrafts(false);
        setSaveStatus("idle");
        setError("Another tab saved a different draft. Copy your writing before reloading to see it.");
        return;
      }
      setDraftPreference(localStorage, enabled);
      setSaveDrafts(enabled);
      if (enabled) writeDraft(localStorage, { content, category });
      lastDraft.current = enabled && content ? { content, category } : null;
      setSaveStatus(enabled && content ? "saved" : "idle");
      setError(null);
    } catch {
      setSaveStatus("unavailable");
      setError("Your browser could not update draft storage. Please check your browser settings before writing private information.");
    }
  }

  // Auto-expand textarea naturally as content grows
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = "auto";
      const minHeight = isStandalonePage ? 240 : 170;
      textarea.style.height = `${Math.min(640, Math.max(minHeight, textarea.scrollHeight))}px`;
    }
  }, [content, isStandalonePage]);

  const draftMayNeedSupport = mayExpressPersonalDistress(content);
  const isTooShort = content.trim().length < 3;
  const isOverCeiling = content.length > TECHNICAL_SAFETY_CEILING;

  const handleSubmit = async () => {
    if (submissionPending.current) return;
    if (isTooShort) {
      setError("Please write at least a few words to share.");
      return;
    }
    if (isOverCeiling) {
      setError(
        "Your reflection has reached the technical safety ceiling. If possible, consider sharing it in parts so nothing is lost."
      );
      return;
    }

    submissionPending.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/thoughts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: content.trim(),
          category,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to share thought.");
      }

      if (!persistDraft("", initialCategory)) {
        setError("Your thought was received, but a copy may still be saved in this browser.");
      }
      setContent("");
      setCategory(initialCategory);
      setClearedMessage(null);

      setDeletionToken(data.deletionToken);
      setIsHeld(data.status === "held");
      setCrisisMessage(data.crisisDetected ? data.crisisMessage : null);
      setSuccessModalOpen(true);
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      submissionPending.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmClear = () => {
    if (!persistDraft("", initialCategory)) {
      setClearModalOpen(false);
      setError("Your browser could not remove the saved draft. Your writing is still here.");
      return;
    }
    setContent("");
    setCategory(initialCategory);
    setClearModalOpen(false);
    setError(null);
    setCrisisMessage(null);
    setClearedMessage(
      "Thank you for giving your thoughts a place to land. You don't have to share them to let them matter."
    );
  };

  const closeSuccess = () => {
    setSuccessModalOpen(false);
    setDeletionToken("");
  };

  return (
    <>
      <div
        className={`rounded-3xl bg-bg-surface border border-border-subtle shadow-md p-6 sm:p-9 transition-colors duration-200 ${className}`}
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-5 border-b border-border-subtle">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl font-medium text-text-primary tracking-tight flex items-center gap-2.5">
              <Feather className="w-5 h-5 text-terracotta" />
              <span>Let it out.</span>
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary mt-1">
              What&apos;s been on your mind lately? Take all the space you need.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {saveStatus === "unavailable" && (
              <span role="status" className="text-xs text-text-secondary">Draft storage unavailable</span>
            )}
            {saveStatus === "saved" && content.trim().length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sage-muted/30 border border-sage/20 text-[11px] text-sage animate-in fade-in duration-150">
                <Check className="w-3 h-3 text-sage" />
                <span>Draft saved</span>
              </span>
            )}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-bg-elevated border border-border-subtle text-xs text-text-secondary">
              <ShieldCheck className="w-3.5 h-3.5 text-sage shrink-0" />
              <span>No account required</span>
            </div>
          </div>
        </div>

        {/* Compassionate post-clearing message */}
        {clearedMessage && (
          <div role="status" className="mb-5 p-4 rounded-2xl bg-terracotta-muted/30 border border-terracotta/20 text-xs sm:text-sm text-text-secondary flex items-start justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-start gap-2.5">
              <Heart className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
              <p className="leading-relaxed font-serif italic text-text-primary/90">
                {clearedMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setClearedMessage(null)}
              className="text-text-muted hover:text-text-primary p-1 rounded-lg hover:bg-bg-elevated transition-colors cursor-pointer shrink-0"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Crisis Support Banner if detected */}
        {(crisisMessage || draftMayNeedSupport) && (
          <CrisisSupportBanner message={crisisMessage || undefined} className="mb-6" />
        )}

        {/* Error notification */}
        {error && (
          <div role="alert" className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-400 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{error}</p>
          </div>
        )}

        {/* Category Selector */}
        <div className="mb-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-text-muted mb-2.5">
            Theme (optional)
          </label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={category === cat.id}
                disabled={!isInitialized || submitting}
                onClick={() => { setCategory(cat.id); persistDraft(content, cat.id); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  category === cat.id
                    ? "bg-terracotta-muted border-terracotta text-terracotta font-semibold"
                    : "bg-bg-elevated/50 border-border-subtle text-text-secondary hover:border-border-strong hover:text-text-primary"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Journal Writing Textarea with Auto-Expansion */}
        <div className="space-y-2.5 mb-5">
          <textarea
            ref={textareaRef}
            id="writing-area"
            aria-label="Write a thought"
            aria-describedby="draft-note"
            readOnly={!isInitialized || submitting}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              persistDraft(e.target.value, category);
              if (error) setError(null);
              if (clearedMessage) setClearedMessage(null);
            }}
            placeholder="What's been on your mind lately? Write as much as you need, in your own time..."
            rows={isStandalonePage ? 10 : 7}
            className="w-full scroll-mt-24 rounded-2xl bg-input-bg border border-border-subtle focus:border-terracotta p-4 sm:p-5 text-base sm:text-lg font-serif text-text-primary placeholder:font-sans placeholder:text-text-muted placeholder:text-sm focus:outline-none transition-colors resize-none leading-relaxed overflow-y-auto"
          />

          {/* Quiet footer notes - No visible restrictive character counter */}
          <label className="flex items-center gap-2 text-xs text-text-secondary px-1">
            <input type="checkbox" checked={saveDrafts} disabled={!isInitialized || submitting} onChange={(event) => changeDraftPreference(event.target.checked)} className="accent-terracotta" />
            Save drafts on this device
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted px-1">
            <Link
              href="/guidelines"
              className="hover:text-text-secondary inline-flex items-center gap-1.5 transition-colors"
            >
              <HelpCircle className="w-3.5 h-3.5 text-sage" />
              <span>Community guidelines</span>
            </Link>

            <span id="draft-note" className="text-xs text-text-muted">
              {saveStatus === "unavailable" ? "Draft storage is unavailable. Copy your writing before leaving." : saveDrafts ? "Drafts are saved in this browser and may be visible to anyone using it." : "Saving is off for this editor. Copy your writing before leaving."}
            </span>
          </div>
        </div>

        {/* Footer Actions with Clear/Leave Option */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-xs text-text-muted">
            <span>Sharing sends your writing for publication or review.</span>
            {content.length > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setClearModalOpen(true)}
                className="inline-flex items-center gap-1 text-text-secondary hover:text-text-primary underline cursor-pointer"
                title="Clear current draft"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear draft</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!isInitialized || submitting || isTooShort || isOverCeiling}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-xs font-semibold tracking-wide uppercase bg-terracotta text-bg-primary hover:bg-terracotta-hover transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm active:scale-[0.98] cursor-pointer shrink-0"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sharing softly...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Share thought</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compassionate Clear Draft Confirmation Modal */}
      <ClearDraftModal
        isOpen={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        onConfirmClear={handleConfirmClear}
      />

      {/* Success Modal */}
      {successModalOpen && <SuccessModal
        isOpen={successModalOpen}
        deletionToken={deletionToken}
        isHeld={isHeld}
        onClose={closeSuccess}
        onReset={() => { closeSuccess(); requestAnimationFrame(() => textareaRef.current?.focus()); }}
      />}
    </>
  );
}
