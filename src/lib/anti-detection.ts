import { prisma } from "./db";

export async function getTargetAccuracy(
  userId: string,
  platform: string,
  configuredMin: number,
  configuredMax: number
): Promise<{ min: number; max: number }> {
  const recentJobs = await prisma.job.findMany({
    where: { userId, platform, status: "COMPLETED", result: { not: undefined } },
    orderBy: { completedAt: "desc" },
    take: 10,
    select: { result: true },
  });

  if (recentJobs.length < 3) {
    return { min: configuredMin, max: configuredMax };
  }

  const scores = recentJobs
    .map((j) => {
      const r = j.result as Record<string, unknown> | null;
      return typeof r?.accuracy === "number" ? r.accuracy : null;
    })
    .filter((s): s is number => s !== null);

  if (scores.length < 3) {
    return { min: configuredMin, max: configuredMax };
  }

  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = 5;
  return {
    min: Math.max(configuredMin, Math.round(avg - variance)),
    max: Math.min(configuredMax, Math.round(avg + variance)),
  };
}

export function humanizeDelay(baseMin: number, baseMax: number): number {
  const range = baseMax - baseMin;
  const u1 = Math.random();
  const u2 = Math.random();
  const gaussian = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const normalized = Math.max(0, Math.min(1, 0.5 + gaussian * 0.2));
  return Math.round(baseMin + normalized * range);
}

export function randomizeSubmissionTime(baseTime: string, varianceMinutes = 30): string {
  const [h, m] = baseTime.split(":").map(Number);
  const totalMins = h * 60 + m;
  const offset = Math.round((Math.random() - 0.5) * 2 * varianceMinutes);
  const adjusted = Math.max(0, Math.min(1439, totalMins + offset));
  return `${Math.floor(adjusted / 60).toString().padStart(2, "0")}:${(adjusted % 60).toString().padStart(2, "0")}`;
}

export function isSchoolHours(timezone = "Europe/London"): boolean {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "numeric", minute: "numeric", hour12: false });
  const parts = formatter.formatToParts(now);
  const hour = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
  const day = new Date().getDay();
  return day >= 1 && day <= 5 && hour >= 8 && hour < 15;
}

export async function checkConflict(userId: string, platform: string): Promise<boolean> {
  const recentActivity = await prisma.activityLog.findFirst({
    where: {
      userId,
      action: "platform:active",
      details: { path: ["platform"], equals: platform },
      createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
    },
  });
  return recentActivity !== null;
}
