export const THOUGHT_CATEGORIES = [
  "querencia", "loneliness", "relationships", "life", "personal-growth", "things-left-unsaid", "hope",
] as const;

export function isThoughtCategory(value: unknown): value is typeof THOUGHT_CATEGORIES[number] {
  return typeof value === "string" && THOUGHT_CATEGORIES.some((category) => category === value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export class InvalidRequest extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

// Limit the actual bytes read, not just the untrusted Content-Length header.
export async function readJsonObject(request: Request, maxBytes = 8192): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidRequest("A request body is required.");
  const decoder = new TextDecoder();
  let size = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new InvalidRequest("Request is too large.", 413);
      }
      json += decoder.decode(value, { stream: true });
    }
    json += decoder.decode();
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest("Invalid JSON request.");
  } finally {
    reader.releaseLock();
  }
}
