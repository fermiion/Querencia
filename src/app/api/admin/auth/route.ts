import { consumeRequestBudget } from "@/lib/requestRateLimit";
import { readJsonObject, InvalidRequest } from "@/lib/requestValidation";
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_SECONDS, checkAdminPasscode, generateAdminToken, COOKIE_NAME, isUserAdmin } from "@/lib/adminAuth";

export async function GET() {
  const isAdmin = await isUserAdmin();
  return NextResponse.json({ authenticated: isAdmin });
}

export async function POST(request: NextRequest) {
  try {
    if ((await consumeRequestBudget("admin:login", 20, 60_000)).limited) {
      return NextResponse.json({ error: "Please wait before trying again." }, { status: 429 });
    }
    const { passcode } = await readJsonObject(request);

    if (!passcode || !checkAdminPasscode(passcode)) {
      return NextResponse.json(
        { error: "Invalid administrative credentials." },
        { status: 401 }
      );
    }

    const token = generateAdminToken();
    const response = NextResponse.json({
      success: true,
      message: "Authenticated successfully.",
    });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_SESSION_SECONDS,
    });

    return response;
  } catch (err) {
    if (err instanceof InvalidRequest) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json(
      { error: "Authentication failed." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({
    success: true,
    message: "Logged out.",
  });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
