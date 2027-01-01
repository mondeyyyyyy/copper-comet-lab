import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { getResolvedSettings, upsertSettings } from "@/lib/settings";

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const platform = searchParams.get("platform") ?? undefined;
  const accountId = searchParams.get("accountId") ?? undefined;
  const scheduleId = searchParams.get("scheduleId") ?? undefined;

  const settings = await getResolvedSettings(session.user.id, platform, accountId, scheduleId);
  return NextResponse.json(settings);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { scope, platform, scopeId, data } = body;

  if (!scope || !data) {
    return NextResponse.json({ error: "scope and data required" }, { status: 400 });
  }

  const normalizedScope = scope.toUpperCase() as "GLOBAL" | "PLATFORM" | "ACCOUNT" | "SCHEDULE";
  const validScopes = ["GLOBAL", "PLATFORM", "ACCOUNT", "SCHEDULE"];
  if (!validScopes.includes(normalizedScope)) {
    return NextResponse.json({ error: "Invalid scope" }, { status: 400 });
  }

  const result = await upsertSettings(session.user.id, normalizedScope, data, platform, scopeId);
  return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
