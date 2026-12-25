import { prisma } from "./db";

export interface WeeklyReport {
  userId: string;
  period: { start: string; end: string };
  tasksCompleted: number;
  tasksFailed: number;
  hoursSaved: number;
  avgAccuracy: number | null;
  platformBreakdown: { platform: string; completed: number; failed: number }[];
  topPlatform: string | null;
}

export async function generateWeeklyReport(userId: string): Promise<WeeklyReport> {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);

  const jobs = await prisma.job.findMany({
    where: { userId, createdAt: { gte: start, lte: end } },
    select: { platform: true, status: true, hoursSaved: true, result: true },
  });

  const completed = jobs.filter((j) => j.status === "COMPLETED");
  const failed = jobs.filter((j) => j.status === "FAILED");

  const hoursSaved = completed.reduce((sum, j) => sum + j.hoursSaved, 0);

  const scores = completed
    .map((j) => {
      const r = j.result as Record<string, unknown> | null;
      return typeof r?.accuracy === "number" ? r.accuracy : null;
    })
    .filter((s): s is number => s !== null);

  const avgAccuracy = scores.length > 0
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;

  const platformMap = new Map<string, { completed: number; failed: number }>();
  for (const job of jobs) {
    const entry = platformMap.get(job.platform) ?? { completed: 0, failed: 0 };
    if (job.status === "COMPLETED") entry.completed++;
    if (job.status === "FAILED") entry.failed++;
    platformMap.set(job.platform, entry);
  }

  const platformBreakdown = Array.from(platformMap.entries()).map(([platform, counts]) => ({
    platform,
    ...counts,
  }));

  const topPlatform = platformBreakdown.length > 0
    ? platformBreakdown.sort((a, b) => b.completed - a.completed)[0].platform
    : null;

  return {
    userId,
    period: { start: start.toISOString(), end: end.toISOString() },
    tasksCompleted: completed.length,
    tasksFailed: failed.length,
    hoursSaved: Math.round(hoursSaved * 10) / 10,
    avgAccuracy,
    platformBreakdown,
    topPlatform,
  };
}
