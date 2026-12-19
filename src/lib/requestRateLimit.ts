import { checkRateLimit } from "./safety";
import { supabaseServer } from "./supabase";

export async function consumeRequestBudget(
  identifier: string,
  maxRequests: number,
  windowMs: number
): Promise<{ limited: boolean; retryAfterSeconds?: number }> {
  // An explicit secret opts the deployment into cross-instance rate limiting.
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret) return checkRateLimit(identifier, maxRequests, windowMs);
  if (secret.length < 32 || !supabaseServer) {
    throw new Error("Shared rate limiting requires a strong secret and configured database.");
  }

  const { data, error } = await supabaseServer.rpc("consume_request_budget", {
    p_bucket_key: identifier,
    p_max_requests: maxRequests,
    p_window_seconds: Math.ceil(windowMs / 1000),
  });
  if (error || typeof data !== "number" || !Number.isFinite(data) || data < 0) {
    // Fail closed rather than silently switching to an independent local budget.
    throw new Error("Shared request budget unavailable.");
  }
  return data > 0 ? { limited: true, retryAfterSeconds: data } : { limited: false };
}
