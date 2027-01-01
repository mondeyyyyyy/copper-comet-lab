import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await requireAuth();
  const { platform, year, accuracy } = await req.json();

  const user = await db.user.findUnique({
    where: { id: session.id },
    select: { settingsOverrides: true },
  });

  const existing = (user?.settingsOverrides as Record<string, unknown>) ?? {};

  await db.user.update({
    where: { id: session.id },
    data: {
      onboardingComplete: true,
      onboardingStep: 4,
      settingsOverrides: {
        ...existing,
        preferredPlatform: platform,
        yearGroup: year ?? null,
        targetAccuracy: accuracy ?? 85,
      },
    },
  });

  return NextResponse.json({ ok: true });
}
