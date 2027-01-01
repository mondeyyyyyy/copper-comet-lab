import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const DAILY_LIMITS: Record<string, number> = {
  TRIAL: 2,
  STARTER: 10,
  PLUS: 30,
  EXAM_PASS: 30,
};

export async function GET() {
  try {
  const session = await requireAuth();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const used = await db.job.count({
    where: {
      userId: session.id,
      createdAt: { gte: today },
    },
  });

  const limit = DAILY_LIMITS[session.tier] ?? 0;

  return NextResponse.json({ used, limit, tier: session.tier });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
