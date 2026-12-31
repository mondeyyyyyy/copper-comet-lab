import { prisma } from "./db";

export async function checkUserDailyLimit(userId: string): Promise<{ allowed: boolean; used: number; limit: number; remaining: number }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { dailyJobLimit: true, jobsUsedToday: true, jobsResetAt: true, tier: true },
  });

  if (!user) return { allowed: false, used: 0, limit: 0, remaining: 0 };

  const now = new Date();
  const resetAt = user.jobsResetAt ? new Date(user.jobsResetAt) : null;
  let used = user.jobsUsedToday;

  if (!resetAt || now.toDateString() !== resetAt.toDateString()) {
    await prisma.user.update({
      where: { id: userId },
      data: { jobsUsedToday: 0, jobsResetAt: now },
    });
    used = 0;
  }

  const limit = user.dailyJobLimit;
  const remaining = Math.max(0, limit - used);

  return { allowed: remaining > 0, used, limit, remaining };
}

export async function incrementUserUsage(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { jobsUsedToday: { increment: 1 } },
  });
}
