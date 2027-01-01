import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;

  const [
    totalJobs,
    completedJobs,
    failedJobs,
    totalHoursSaved,
    connectedAccounts,
    activeSchedules,
    weeklyJobs,
  ] = await Promise.all([
    prisma.job.count({ where: { userId } }),
    prisma.job.count({ where: { userId, status: "COMPLETED" } }),
    prisma.job.count({ where: { userId, status: "FAILED" } }),
    prisma.job.aggregate({ where: { userId, status: "COMPLETED" }, _sum: { hoursSaved: true } }),
    prisma.connectedAccount.count({ where: { userId } }),
    prisma.schedule.count({ where: { userId, enabled: true } }),
    prisma.job.count({
      where: {
        userId,
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
    }),
  ]);

  // Completion heatmap: last 90 days
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const heatmapRaw = await prisma.job.findMany({
    where: { userId, status: "COMPLETED", completedAt: { gte: ninetyDaysAgo } },
    select: { completedAt: true },
  });

  const heatmap: Record<string, number> = {};
  for (const job of heatmapRaw) {
    if (job.completedAt) {
      const key = job.completedAt.toISOString().split("T")[0];
      heatmap[key] = (heatmap[key] ?? 0) + 1;
    }
  }

  // Score history (from job results)
  const recentScores = await prisma.job.findMany({
    where: { userId, status: "COMPLETED", result: { not: undefined } },
    select: { platform: true, result: true, completedAt: true },
    orderBy: { completedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({
    totalJobs,
    completedJobs,
    failedJobs,
    successRate: totalJobs > 0 ? Math.round((completedJobs / totalJobs) * 100) : 0,
    hoursSaved: totalHoursSaved._sum.hoursSaved ?? 0,
    connectedAccounts,
    activeSchedules,
    weeklyJobs,
    heatmap,
    recentScores,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
