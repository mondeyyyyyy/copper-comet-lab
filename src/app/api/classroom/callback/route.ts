import { NextRequest, NextResponse } from "next/server";
import { exchangeCode, saveConnection } from "@/lib/classroom";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  if (!code || !state) {
    return NextResponse.redirect(new URL("/dashboard/settings?error=classroom_failed", req.url));
  }

  try {
    const tokens = await exchangeCode(code);
    if (!tokens.refresh_token) {
      return NextResponse.redirect(new URL("/dashboard/settings?error=no_refresh_token", req.url));
    }
    await saveConnection(state, tokens.refresh_token);
    return NextResponse.redirect(new URL("/dashboard/settings?classroom=connected", req.url));
  } catch {
    return NextResponse.redirect(new URL("/dashboard/settings?error=classroom_failed", req.url));
  }
}
