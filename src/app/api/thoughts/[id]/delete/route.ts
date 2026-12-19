import { consumeRequestBudget } from "@/lib/requestRateLimit";
import { requestRateIdentity } from "@/lib/safety";
import { readJsonObject, InvalidRequest, isUuid } from "@/lib/requestValidation";
import { NextRequest, NextResponse } from "next/server";
import { ThoughtService } from "@/lib/services/thoughtService";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid thought ID." }, { status: 400 });
    const ip = requestRateIdentity(request);
    if ((await consumeRequestBudget(`delete:${ip}`, 10, 60_000)).limited) return NextResponse.json({ error: "Please wait before trying again." }, { status: 429 });
    const { deletionToken } = await readJsonObject(request);

    if (!deletionToken || typeof deletionToken !== "string") {
      return NextResponse.json(
        { error: "Deletion key is required." },
        { status: 400 }
      );
    }

    const result = await ThoughtService.deleteThought(id, deletionToken);

    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.message,
    });
  } catch (err) {
    if (err instanceof InvalidRequest) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Could not delete thought.");
    return NextResponse.json(
      { error: "An unexpected error occurred while deleting." },
      { status: 500 }
    );
  }
}
