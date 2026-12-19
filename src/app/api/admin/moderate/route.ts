import { readJsonObject, InvalidRequest, isUuid } from "@/lib/requestValidation";
import { NextRequest, NextResponse } from "next/server";
import { isUserAdmin } from "@/lib/adminAuth";
import { ThoughtService } from "@/lib/services/thoughtService";

export async function POST(request: NextRequest) {
  const isAdmin = await isUserAdmin();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized access." }, { status: 401 });
  }

  try {
    const body = await readJsonObject(request);
    const { actionType, thoughtId, reportId, decision, action, notes } = body;

    if (actionType === "thought" && isUuid(thoughtId) && (decision === "approved" || decision === "removed" || decision === "held")) {
      const result = await ThoughtService.applyModerationAction({
        thoughtId,
        decision,
        notes: typeof notes === "string" ? notes.slice(0, 1000) : undefined,
      });
      if (!result.success) return NextResponse.json({ error: "Item not found or already resolved." }, { status: 404 });
      return NextResponse.json({ success: true, message: "Moderation action applied." });
    }

    if (actionType === "report" && isUuid(reportId) && (action === "dismiss" || action === "remove_content")) {
      const result = await ThoughtService.resolveReport({
        reportId,
        action,
        notes: typeof notes === "string" ? notes.slice(0, 1000) : undefined,
      });
      if (!result.success) return NextResponse.json({ error: "Item not found or already resolved." }, { status: 404 });
      return NextResponse.json({ success: true, message: "Report resolved." });
    }

    return NextResponse.json({ error: "Invalid action parameters." }, { status: 400 });
  } catch (err) {
    if (err instanceof InvalidRequest) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Admin moderation error:", err);
    return NextResponse.json(
      { error: "Failed to apply moderation decision." },
      { status: 500 }
    );
  }
}
