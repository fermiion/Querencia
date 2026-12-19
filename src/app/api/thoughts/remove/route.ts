import { LEGACY_NAMESPACE } from "@/lib/legacyStorage";
import { consumeRequestBudget } from "@/lib/requestRateLimit";
import { NextRequest, NextResponse } from "next/server";
import { InvalidRequest, readJsonObject } from "@/lib/requestValidation";
import { requestRateIdentity } from "@/lib/safety";
import { ThoughtService } from "@/lib/services/thoughtService";

const tokenFormat = new RegExp(`^(?:querencia|${LEGACY_NAMESPACE})-del-[a-f0-9]{32}$`);

export async function POST(request: NextRequest) {
  const respond = (body: object, status: number) => NextResponse.json(body, {
    status, headers: { "Cache-Control": "no-store" },
  });
  try {
    const ip = requestRateIdentity(request);
    if ((await consumeRequestBudget(`delete:${ip}`, 10, 60_000)).limited) {
      return respond({ error: "Please wait before trying again." }, 429);
    }
    const { deletionToken } = await readJsonObject(request);
    if (typeof deletionToken !== "string" || !tokenFormat.test(deletionToken.trim())) {
      return respond({ error: "Please check the format of your deletion key." }, 400);
    }
    const result = await ThoughtService.deleteByToken(deletionToken);
    if (!result.success) return respond({ error: "No thought matched this key. Check it and try again." }, 404);
    return respond({ success: true }, 200);
  } catch (error) {
    if (error instanceof InvalidRequest) return respond({ error: error.message }, error.status);
    return respond({ error: "Could not remove your thought right now. Please try again." }, 500);
  }
}
