"use client";

import { SaveBookmark } from "@/context/Account";
import React, { useState, useId, useRef } from "react";
import type { PublicThought, ReactionType } from "@/lib/services/thoughtService";
import { ReportModal } from "./ReportModal";
import { DeleteModal } from "./DeleteModal";
import { mayDiscussSensitiveTopics, thoughtPreview } from "@/lib/readingComfort";
import {
  Heart,
  Users,
  SunMedium,
  CheckCircle2,
  MoreHorizontal,
  Flag,
  Trash2,
  Clock,
  Sparkles,
  Shield,
  ChevronDown,
  ChevronUp,
  EyeOff,
} from "lucide-react";

interface ThoughtCardProps {
  thought: PublicThought;
  onDeleted?: (id: string) => void;
  className?: string;
}

// Category labels
const CATEGORY_MAP: Record<string, string> = {
  querencia: "Querencia Thoughts",
  loneliness: "Loneliness",
  relationships: "Relationships",
  life: "Life",
  "personal-growth": "Personal Growth",
  "things-left-unsaid": "Things Left Unsaid",
  hope: "Hope",
};

// Format relative time calmly
function formatRelativeTime(dateString: string): string {
  try {
    const now = Date.now();
    const date = new Date(dateString).getTime();
    const diffSeconds = Math.max(0, Math.floor((now - date) / 1000));

    if (diffSeconds < 60) return "Just now";
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(dateString).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Recently";
  }
}


export function ThoughtCard({
  thought,
  onDeleted,
  className = "",
}: ThoughtCardProps) {
  const [userReacted, setUserReacted] = useState<Record<string, boolean>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [reacting, setReacting] = useState<string | null>(null);
  const [reactionError, setReactionError] = useState(false);

  // Accessible expand/collapse for very lengthy stories
  const preview = thoughtPreview(thought.content);
  const isLengthy = preview.truncated;
  const [isExpanded, setIsExpanded] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const sensitive = mayDiscussSensitiveTopics(thought.content);
  const showContent = !sensitive || revealed;
  const contentId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);

  const handleReact = async (type: ReactionType) => {
    if (reacting || userReacted[type]) return;

    setReacting(type);
    setReactionError(false);

    try {
      const response = await fetch(`/api/thoughts/${thought.id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reactionType: type }),
      });
      if (!response.ok) throw new Error("Reaction failed");
      setUserReacted((prev) => ({ ...prev, [type]: true }));
    } catch {
      setReactionError(true);
    } finally {
      setReacting(null);
    }
  };

  const reactionButtons: {
    type: ReactionType;
    label: string;
    icon: React.ElementType;
    activeColor: string;
  }[] = [
    {
      type: "hear_you",
      label: "I hear you",
      icon: Heart,
      activeColor: "text-terracotta border-terracotta/40 bg-terracotta-muted/40",
    },
    {
      type: "not_alone",
      label: "You're not alone",
      icon: Users,
      activeColor: "text-sage border-sage/40 bg-sage-muted/40",
    },
    {
      type: "warmth",
      label: "Sending warmth",
      icon: SunMedium,
      activeColor: "text-amber-500 border-amber-500/40 bg-amber-500/15",
    },
    {
      type: "understand",
      label: "I understand",
      icon: CheckCircle2,
      activeColor: "text-terracotta border-terracotta/40 bg-terracotta-muted/40",
    },
  ];

  // Split content into clean paragraphs while preserving line breaks
  const paragraphs = (isExpanded ? thought.content : preview.content).split(/\n\s*\n/);

  if (isHidden) return (
    <div className="rounded-2xl border border-border-subtle bg-bg-surface px-5 py-4 flex items-center justify-between gap-3 text-sm text-text-secondary">
      <span role="status">Reflection hidden.</span>
      <button className="underline text-terracotta py-2" onClick={() => setIsHidden(false)}>Undo</button>
    </div>
  );

  return (
    <>
      <article
        className={`group relative rounded-2xl bg-bg-surface border border-border-subtle hover:border-border-strong p-6 sm:p-8 transition-all duration-200 shadow-xs hover:shadow-md ${className}`}
      >
        {/* Top Header Row */}
        <div className="flex items-center justify-between gap-3 text-xs text-text-muted mb-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-bg-elevated border border-border-subtle text-text-secondary text-xs font-medium">
              <Sparkles className="w-3 h-3 text-terracotta" />
              <span>{CATEGORY_MAP[thought.category] || "Querencia Thought"}</span>
            </span>

            {thought.is_demonstration && (
              <span className="text-[10px] uppercase tracking-wider text-text-muted px-2 py-0.5 rounded-md bg-bg-elevated/70 border border-border-subtle">
                Demo sample
              </span>
            )}

            <span className="inline-flex items-center gap-1 text-text-muted text-xs">
              <Clock className="w-3 h-3" />
              <time dateTime={thought.created_at}>
                {formatRelativeTime(thought.created_at)}
              </time>
            </span>
          </div>

          {/* Options Menu Dropdown */}
          <div className="relative" onKeyDown={(event) => { if (event.key === "Escape") { setMenuOpen(false); menuButton.current?.focus(); } }}>
            <button
              type="button"
              ref={menuButton}
              onClick={() => setMenuOpen(!menuOpen)}
              className="min-h-11 min-w-11 grid place-items-center p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-elevated transition-colors cursor-pointer"
              aria-label="Thought options"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-8 z-20 w-48 rounded-xl bg-bg-elevated border border-border-strong shadow-xl py-1 text-xs">
                  <button type="button" onClick={() => { setMenuOpen(false); setIsHidden(true); }}
                    className="w-full flex items-center gap-2 px-3.5 py-3 text-text-secondary hover:text-text-primary hover:bg-bg-surface text-left">
                    <EyeOff className="w-4 h-4" aria-hidden="true" /> Hide this thought
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-text-secondary hover:text-text-primary hover:bg-bg-surface text-left transition-colors cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5 text-text-muted" />
                    <span>Report thought</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setDeleteModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-text-secondary hover:text-red-400 hover:bg-bg-surface text-left transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete with guest key</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Thought Main Content in Lora serif with complete paragraph spacing */}
        <div className="mb-6 relative">
          {sensitive && <div className="mb-4 rounded-xl border border-border-subtle bg-bg-elevated/50 p-4 text-sm text-text-secondary">
            <p>This reflection may discuss distress or sensitive experiences.</p>
            <button type="button" className="mt-2 py-2 font-medium text-terracotta underline"
              aria-expanded={revealed} aria-controls={contentId}
              onClick={() => setRevealed(!revealed)}>
              {revealed ? "Hide reflection" : "Read when ready"}
            </button>
          </div>}
          <div id={contentId} hidden={!showContent}
            className="space-y-4 font-serif text-lg sm:text-xl text-text-primary leading-relaxed font-normal select-text">
            {showContent && paragraphs.map((para, idx) => (
              <p key={idx} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {para}{!isExpanded && isLengthy && idx === paragraphs.length - 1 ? "…" : ""}
              </p>
            ))}
          </div>

          <SaveBookmark id={thought.id}/>
          {/* Accessible Expand/Collapse Button for lengthy stories */}
          {showContent && isLengthy && (
            <div className="pt-3">
              <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-terracotta hover:underline cursor-pointer py-1"
                aria-expanded={isExpanded}
                aria-controls={contentId}
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>Show less</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span>Read full story</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Card Footer: Metadata and Supportive Reactions without Numerical Metrics */}
        <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-text-muted flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-sage" />
            <span>Shared without a public profile</span>
          </div>

          {/* Supportive Reactions Grid - Pure Kindness, No Numerical Counts */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Supportive reactions"
          >
            {reactionButtons.map((btn) => {
              const Icon = btn.icon;
              const isSelected = userReacted[btn.type];

              return (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() => handleReact(btn.type)}
                  aria-pressed={Boolean(isSelected)}
                  disabled={Boolean(reacting) || Boolean(isSelected)}
                  aria-label={isSelected ? `${btn.label} (sent)` : btn.label}
                  title={btn.label}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-lg text-xs font-medium border transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? btn.activeColor
                      : "border-border-subtle bg-bg-elevated/60 text-text-secondary hover:text-text-primary hover:border-border-strong active:scale-95"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isSelected ? "fill-current" : ""
                    }`}
                  />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        {reactionError && <p role="alert" className="mt-3 text-sm text-text-secondary">Could not send your reaction. Please try again.</p>}
      </article>

      {/* Modals */}
      {reportModalOpen && <ReportModal
        thoughtId={thought.id}
        isOpen={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
      />}

      {deleteModalOpen && <DeleteModal
        thoughtId={thought.id}
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onDeleted={(id) => onDeleted?.(id)}
      />}
    </>
  );
}
