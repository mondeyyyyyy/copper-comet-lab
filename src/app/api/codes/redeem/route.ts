import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { redeemCode } from "@/lib/codes";

const redeemAttempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: Request) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const now = Date.now();
  const limit = redeemAttempts.get(userId);

  if (limit && limit.resetAt > now && limit.count >= 3) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 }
    );
  }

  if (!limit || limit.resetAt <= now) {
    redeemAttempts.set(userId, { count: 1, resetAt: now + 60_000 });
  } else {
    limit.count++;
  }

  const body = await req.json();
  const { code } = body;

  if (!code || typeof code !== "string") {
    return NextResponse.json({ error: "Code is required" }, { status: 400 });
  }

  const result = await redeemCode(code, userId);

  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    tier: result.tier,
    expiresAt: result.expiresAt.toISOString(),
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
