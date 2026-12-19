import { consumeRequestBudget } from "@/lib/requestRateLimit";
import { readJsonObject, InvalidRequest, isUuid } from "@/lib/requestValidation";
import { NextRequest, NextResponse } from "next/server";
import { ThoughtService, ReactionType } from "@/lib/services/thoughtService";
import { requestRateIdentity } from "@/lib/safety";

const ALLOWED_REACTIONS: ReactionType[] = [
  "hear_you",
  "not_alone",
  "warmth",
  "understand",
];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid thought ID." }, { status: 400 });
    const ip = requestRateIdentity(request);

    // Rate limit reaction frequency (up to 30 per minute across thoughts)
    const rateCheck = await consumeRequestBudget(`react-${ip}`, 30, 60 * 1000);
    if (rateCheck.limited) {
      return NextResponse.json(
        { error: "Please pause for a moment before reacting again." },
        { status: 429 }
      );
    }

    const { reactionType } = await readJsonObject(request);

    if (!reactionType || !ALLOWED_REACTIONS.includes(reactionType as ReactionType)) {
      return NextResponse.json(
        { error: "Invalid reaction type." },
        { status: 400 }
      );
    }

    const result = await ThoughtService.addReaction(id, reactionType as ReactionType);
    if (!result.success) {
      return NextResponse.json(
        { error: "Thought not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (err) {
    if (err instanceof InvalidRequest) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Reaction error:", err);
    return NextResponse.json(
      { error: "Failed to record reaction." },
      { status: 500 }
    );
  }
}
