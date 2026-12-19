import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { mayExpressPersonalDistress } from "./readingComfort";

/**
 * Safety and Multi-layered Content Moderation Engine
 * 
 * Philosophy:
 * - Emotional distress and suffering are allowed and embraced with compassionate crisis guidance.
 * - Targeted harassment, violent threats, doxxing, and active encouragement of self-harm are blocked or held.
 */

export interface ModerationResult {
  allowed: boolean;
  status: "published" | "held" | "blocked";
  crisisDetected: boolean;
  reason?: string;
  crisisMessage?: string;
}

// Patterns that actively encourage harm to others or self (strictly blocked)
const HARMFUL_ENCOURAGEMENT_PATTERNS = [
  /(?:तुम्हें मर जाना चाहिए|खुदकुशी कर लो|आत्महत्या कर लो)/u,
  /\b(?:tumhe mar jana chahiye|khudkushi kar lo|aatmahatya kar lo)\b/i,
  /\b(kill\s+yourself|kys|go\s+die|hang\s+yourself)\b/i,
  /\b(you\s+should\s+die|you\s+deserve\s+to\s+die|drink\s+bleach)\b/i,
  /\b(cut\s+yourself|end\s+your\s+life|you\s+should\s+(?:not\s+continue\s+your\s+life|commit\s+suicide))\b/i,
];

// Targeted threats and violence towards others (strictly blocked)
const VIOLENT_THREAT_PATTERNS = [
  /\b(i\s+will\s+kill\s+you|i\s+will\s+murder\s+you|i'm\s+going\s+to\s+shoot|i\s+will\s+bomb)\b/i,
  /\b(i\s+will\s+doxx|track\s+down\s+and\s+kill)\b/i,
];

// Severe hate speech & slurs (held or blocked)
const HATE_SPEECH_PATTERNS = [
  /\b(gas\s+the\s+jews|nigger|faggot|chink|kike)\b/i,
];

// Expressions of personal emotional pain & crisis (Allowed, but trigger compassionate support resources)
const PERSONAL_CRISIS_PATTERNS = [
  /\b(want\s+to\s+die|don't\s+want\s+to\s+live\s+anymore|feel\s+like\s+ending\s+it)\b/i,
  /\b(tired\s+of\s+living|no\s+reason\s+to\s+live|hopeless|cannot\s+go\s+on)\b/i,
  /\b(hurting\s+myself|self\s*harm|overdose|nobody\s+cares\s+if\s+i\s+die)\b/i,
  /\b(heavy\s+burden|lost\s+everything|can't\s+take\s+the\s+pain)\b/i,
  /\b(commit\s+suicide|kill\s+myself|end\s+my\s+life|suicidal)\b/i,
];

// Spam / Gibberish detection
function isGibberishOrRepetition(text: string): boolean {
  // Restrict repetition checks to the complete text, so long emotional writing
  // containing an expressive repeated character is not rejected.
  const compact = text.replace(/\s/g, "");
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(compact)) return true;
  if (compact.length >= 16 && /^(.)\1{15,}$/u.test(compact)) return true;
  if (!/\s/.test(text) && compact.length >= 32 &&
      /^(.{1,12})\1{7,}$/u.test(compact)) return true;

  // Mostly invisible characters or punctuation are not meaningful posts.
  if (compact.length > 40 && new Set(compact.toLowerCase()).size < 4) return true;

  return false;
}

// Technical safety ceiling for server requests (100,000 characters)
export const TECHNICAL_SAFETY_CEILING = 100000;

/**
 * Evaluates a submitted thought against safety layers
 */
export function evaluateThoughtSafety(content: string): ModerationResult {
  const trimmed = content.trim();
  const screened = trimmed.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[‘’]/g, "'");

  // Layer 1: Basic validation
  if (!trimmed || trimmed.length < 3) {
    return {
      allowed: false,
      status: "blocked",
      crisisDetected: false,
      reason: "Your thought is too brief to share. Take your time and write a little more.",
    };
  }

  // Generous technical safety ceiling (100,000 characters)
  if (trimmed.length > TECHNICAL_SAFETY_CEILING) {
    return {
      allowed: false,
      status: "blocked",
      crisisDetected: false,
      reason: "Your reflection has reached the technical safety ceiling. If possible, consider sharing it in parts so nothing is lost.",
    };
  }

  if (isGibberishOrRepetition(screened)) {
    return {
      allowed: false,
      status: "blocked",
      crisisDetected: false,
      reason: "The submission appears to contain repetitive or meaningless text.",
    };
  }

  // Layer 2: Harmful encouragement & threats (blocked)
  for (const pattern of HARMFUL_ENCOURAGEMENT_PATTERNS) {
    if (pattern.test(screened)) {
      return {
        allowed: false,
        status: "blocked",
        crisisDetected: false,
        reason: "Content encouraging harm to self or others is strictly prohibited on Querencia.",
      };
    }
  }

  for (const pattern of VIOLENT_THREAT_PATTERNS) {
    if (pattern.test(screened)) {
      return {
        allowed: false,
        status: "blocked",
        crisisDetected: false,
        reason: "Threats of violence are not permitted.",
      };
    }
  }

  const crisisDetected = mayExpressPersonalDistress(screened) || PERSONAL_CRISIS_PATTERNS.some((pattern) => pattern.test(screened));
  const crisisMessage = crisisDetected
    ? "We hear your pain, and you don't have to carry this alone. Confidential support is available if you need it."
    : undefined;

  // Multiple external links may be advertising. Hold for review rather than
  // rejecting legitimate resources or personal writing.
  if ((screened.match(/(?:https?:\/\/|www\.)[^\s]+/gi) || []).length >= 4) {
    return { allowed: true, status: "held", crisisDetected, crisisMessage, reason: "This reflection contains several links and needs review." };
  }

  // Hold obvious contact details for review (not a comprehensive PII detector).
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(screened) ||
      /(?:\+91[ -]?)?\b[6-9]\d{9}\b/.test(screened)) {
    return { allowed: true, status: "held", crisisDetected, crisisMessage, reason: "This reflection may contain private contact details and needs review." };
  }

  // Layer 3: Hate speech (held for moderator review)
  for (const pattern of HATE_SPEECH_PATTERNS) {
    if (pattern.test(screened)) {
      return {
        allowed: true,
        status: "held",
        crisisDetected,
        crisisMessage,
        reason: "This submission was flagged for review by our moderation team.",
      };
    }
  }

  // Safe to publish!
  return {
    allowed: true,
    status: "published",
    crisisDetected,
    crisisMessage,
  };
}

// Per-process abuse protection. For multiple server instances, use a shared
// rate limiter at the trusted deployment edge.
interface RateLimitRecord {
  timestamps: number[];
  expiresAt: number;
}
const rateLimitMap = new Map<string, RateLimitRecord>();
const rateSecret = randomBytes(32);
const MAX_RATE_KEYS = 10_000;
let nextCleanup = 0;

/** Use only validated IPs from a header overwritten by a trusted proxy. */
export function requestRateIdentity(request: Request): string {
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const raw = header ? request.headers.get(header)?.trim() : undefined;
  const ip = raw && isIP(raw) ? raw : "unknown";
  return createHmac("sha256", process.env.RATE_LIMIT_SECRET || rateSecret).update(ip).digest("hex");
}

export function checkRateLimit(
  identifier: string,
  maxRequests = 5,
  windowMs = 60 * 1000
): { limited: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  if (now >= nextCleanup) {
    for (const [key, record] of rateLimitMap) {
      if (record.expiresAt <= now) rateLimitMap.delete(key);
    }
    nextCleanup = now + 30_000;
  }
  const existing = rateLimitMap.get(identifier);
  if (!existing && rateLimitMap.size >= MAX_RATE_KEYS) {
    return { limited: true, retryAfterSeconds: 60 };
  }
  const timestamps = (existing?.timestamps || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    return { limited: true, retryAfterSeconds: Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000)) };
  }
  timestamps.push(now);
  rateLimitMap.set(identifier, { timestamps, expiresAt: now + windowMs });
  return { limited: false };
}
