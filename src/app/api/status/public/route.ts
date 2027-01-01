import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
  // public — no auth needed
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  const recentJobs = await db.job.findMany({
    where: { createdAt: { gte: oneHourAgo } },
    select: { status: true, platform: true },
  });

  const platforms = new Map<string, { total: number; failed: number }>();
  for (const j of recentJobs) {
    if (!j.platform) continue;
    const p = platforms.get(j.platform) ?? { total: 0, failed: 0 };
    p.total++;
    if (j.status === "FAILED") p.failed++;
    platforms.set(j.platform, p);
  }

  const status: Record<string, "operational" | "degraded" | "down"> = {};
  for (const [name, stats] of Array.from(platforms.entries())) {
    const failRate = stats.total > 0 ? stats.failed / stats.total : 0;
    status[name] = failRate > 0.5 ? "down" : failRate > 0.2 ? "degraded" : "operational";
  }

  const activeUsers = await db.user.count({
    where: { tier: { in: ["STARTER", "PLUS", "EXAM_PASS", "TRIAL"] } },
  });

  const jobsToday = await db.job.count({
    where: { createdAt: { gte: new Date(now.toISOString().split("T")[0]) } },
  });

  return NextResponse.json({
    overall: Object.values(status).some((s) => s === "down") ? "issues" : "all good",
    platforms: status,
    stats: { activeUsers, jobsToday },
    checkedAt: now.toISOString(),
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
