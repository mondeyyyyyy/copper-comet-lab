import { NextResponse } from "next/server";
import { getSession, requireActiveTier } from "@/lib/auth";
import { addAccount, getAccounts, getPlatformLimit } from "@/lib/vault";
import { isValidPlatform, type PlatformKey } from "@/lib/platforms";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accounts = await getAccounts(session.user.id);
  return NextResponse.json(accounts);
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireActiveTier();
  } catch {
    return NextResponse.json({ error: "Subscription required" }, { status: 403 });
  }

  const body = await req.json();
  const { platform, username, password, nickname } = body;

  if (!platform || !username || !password) {
    return NextResponse.json(
      { error: "platform, username, and password are required" },
      { status: 400 }
    );
  }

  if (!isValidPlatform(platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  const accountCount = await db.connectedAccount.count({
    where: { userId: user.id },
  });

  const limit = getPlatformLimit(user.tier);
  if (accountCount >= limit) {
    return NextResponse.json(
      { error: `Your tier allows up to ${limit} platform accounts` },
      { status: 403 }
    );
  }

  try {
    const account = await addAccount({
      userId: user.id,
      platform: platform as PlatformKey,
      username,
      password,
      nickname,
    });

    return NextResponse.json(
      { id: account.id, platform: account.platform, nickname: account.nickname },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add account";
    const isDuplicate = message.includes("Unique constraint") || message.includes("already");
    return NextResponse.json({ error: isDuplicate ? "You already have an account for this platform" : message }, { status: isDuplicate ? 409 : 400 });
  }
}
