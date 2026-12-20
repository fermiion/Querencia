"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, CheckCheck, KeyRound, ArrowRight, X } from "lucide-react";

import { Modal } from "@/components/common/Modal";

interface SuccessModalProps {
  isOpen: boolean;
  deletionToken: string;
  remembered?: boolean;
  isHeld?: boolean;
  onClose: () => void;
  onReset: () => void;
}

export function SuccessModal({
  isOpen,
  deletionToken,
  remembered,
  isHeld = false,
  onClose,
  onReset,
}: SuccessModalProps) {
  const [copied, setCopied] = useState(false);



  const [copyFailed, setCopyFailed] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(deletionToken);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <Modal isOpen={isOpen} titleId="success-modal-title" onClose={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl bg-bg-surface border border-border-strong shadow-2xl p-6 sm:p-8 text-text-primary space-y-6">
        {/* Subtle, accessible Top-Right Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 sm:top-5 sm:right-5 p-2 rounded-xl text-text-secondary hover:text-text-primary bg-bg-surface hover:bg-bg-elevated border border-transparent hover:border-border-subtle transition-all duration-150 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
          aria-label="Close modal"
          title="Close modal"
        >
          <X className="w-5 h-5 transition-transform duration-150 hover:rotate-90" />
        </button>

        <div className="w-14 h-14 rounded-full bg-sage-muted text-sage flex items-center justify-center mx-auto">
          <Check className="w-7 h-7" />
        </div>

        <div className="text-center space-y-2">
          <h2
            id="success-modal-title"
            className="font-serif text-2xl sm:text-3xl font-medium text-text-primary"
          >
            {isHeld ? "Your words have been received" : "Your words have been released"}
          </h2>
          <p className="text-sm text-text-secondary max-w-md mx-auto leading-relaxed">
            {isHeld
              ? "Because our safety guidelines flagged sensitive phrases, a moderator will discreetly review your thought before it appears publicly."
              : "Thank you for trusting this space with your words. Your thought is now public."}
          </p>
        </div>

        {!deletionToken ? <Link href="/account" className="block text-terracotta underline">Manage this post in My thoughts</Link> : (
        <div className="rounded-xl border border-border-strong bg-bg-elevated p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-terracotta">
            <KeyRound className="w-4 h-4" />
            <span>Your Private Deletion Key</span>
          </div>

          <p className="text-xs text-text-muted leading-relaxed">
            Because you posted as a guest, this random secret key is your{" "}
            <strong>only proof of ownership</strong>. The server stores only its hash. {remembered ? "This tab remembers it for this session. Anyone using this tab can remove your post." : "This tab could not remember it."}
            Save it now if you ever want to delete your thought in the future. Use the{" "}<Link href="/remove" onClick={onClose} className="underline">remove your thought</Link>{" "}page, even if it is awaiting review.
          </p>

          {copyFailed && <p role="status">Select and copy the key manually.</p>}
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 px-3 py-2.5 rounded-lg bg-input-bg border border-border-subtle font-mono text-xs text-text-primary select-all break-all">
              {deletionToken}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-terracotta text-bg-primary hover:bg-terracotta-hover transition-colors shrink-0 cursor-pointer"
              aria-label="Copy secret deletion key to clipboard"
            >
              {copied ? (
                <>
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        )}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={onReset}
            className="w-full sm:w-auto px-4 py-2.5 rounded-lg text-sm text-text-secondary hover:text-text-primary hover:bg-bg-elevated transition-colors text-center cursor-pointer"
          >
            Write another thought
          </button>

          <Link
            href="/explore"
            onClick={onClose}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-terracotta text-bg-primary hover:bg-terracotta-hover transition-colors cursor-pointer"
          >
            <span>Read other stories</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </Modal>
  );
}
