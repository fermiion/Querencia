import { requireAccount } from "@/lib/accountAuth";
import { consumeRequestBudget } from "@/lib/requestRateLimit";
import { readJsonObject, InvalidRequest, isThoughtCategory } from "@/lib/requestValidation";
import { NextRequest, NextResponse } from "next/server";
import { ThoughtService } from "@/lib/services/thoughtService";
import { evaluateThoughtSafety, requestRateIdentity } from "@/lib/safety";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get("page") ?? "1");
    const limit = Number(searchParams.get("limit") ?? "12");
    const category = searchParams.get("category") || "all";

    if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50 || (category !== "all" && !isThoughtCategory(category))) return NextResponse.json({ error: "Invalid feed parameters." }, { status: 400 });
    const result = await ThoughtService.getThoughts({ page, limit, category });
    return NextResponse.json(result);
  } catch (err) {
    console.error("GET /api/thoughts error:", err);
    return NextResponse.json(
      { error: "Could not retrieve thoughts at this moment." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    // 1. Technical Abuse Prevention: Rate Limiting by IP
    const ip = requestRateIdentity(request);

    const rateCheck = await consumeRequestBudget(`thought:${ip}`, 8, 60 * 1000);
    if (rateCheck.limited) {
      return NextResponse.json(
        {
          error: `Please take a breath. You may share another thought in ${rateCheck.retryAfterSeconds} seconds.`,
        },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfterSeconds ?? 60) } }
      );
    }

    const body = await readJsonObject(request, 650_000);
    const { content, category } = body;

    if (!content || typeof content !== "string") {
      return NextResponse.json(
        { error: "Content is required." },
        { status: 400 }
      );
    }

    if (category !== undefined && !isThoughtCategory(category)) return NextResponse.json({ error: "Invalid theme." }, { status: 400 });
    const trimmedContent = content.trim();

    const safety = evaluateThoughtSafety(trimmedContent);
    if (!safety.allowed && safety.status === "blocked") {
      return NextResponse.json(
        { error: safety.reason || "Unable to publish this submission." },
        { status: 400 }
      );
    }

    // 4. Save Thought directly without any similarity blocking or confirmation modals
    // Different people expressing similar or identical feelings are fully welcomed.
    const initialStatus = safety.status === "held" ? "held" : "published";
    const owner = request.headers.has("authorization") ? await requireAccount(request) : null;
    const result = await ThoughtService.createThought({
      ownerId: owner?.id,
      content: trimmedContent,
      category: isThoughtCategory(category) ? category : "querencia",
      status: initialStatus,
    });

    return NextResponse.json(
      {
        success: true,
        thought: result.thought,
        deletionToken: owner ? undefined : result.deletionToken,
        status: initialStatus,
        crisisDetected: safety.crisisDetected,
        crisisMessage: safety.crisisMessage,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof InvalidRequest) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Could not save thought.");
    return NextResponse.json(
      { error: "An unexpected error occurred while saving your thought." },
      { status: 500 }
    );
  }
}
