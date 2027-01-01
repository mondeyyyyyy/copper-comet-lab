import { getSession, requireAdmin } from "@/lib/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAdmin();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!adminEmails.includes(session.user.email.toLowerCase())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    activeUsers7d,
    newUsers30d,
    tierBreakdown,
    totalJobs,
    completedJobs,
    failedJobs,
    totalHoursSaved,
    jobsByPlatform,
    dailyJobs,
    activeSchedules,
    totalAccounts,
    waitlistCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { jobs: { some: { createdAt: { gte: sevenDaysAgo } } } } }),
    prisma.user.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    prisma.user.groupBy({ by: ["tier"], _count: true }),
    prisma.job.count(),
    prisma.job.count({ where: { status: "COMPLETED" } }),
    prisma.job.count({ where: { status: "FAILED" } }),
    prisma.job.aggregate({ where: { status: "COMPLETED" }, _sum: { hoursSaved: true } }),
    prisma.job.groupBy({ by: ["platform"], _count: true, orderBy: { _count: { platform: "desc" } } }),
    prisma.job.count({ where: { createdAt: { gte: new Date(now.toDateString()) } } }),
    prisma.schedule.count({ where: { enabled: true } }),
    prisma.connectedAccount.count(),
    prisma.waitlistEntry.count({ where: { admittedAt: null } }),
  ]);

  // Revenue estimate based on tier counts
  const tiers = Object.fromEntries(tierBreakdown.map((t: { tier: string; _count: number }) => [t.tier, t._count]));
  const estimatedMRR = (tiers.STARTER ?? 0) * 5 + (tiers.PLUS ?? 0) * 10 + (tiers.EXAM_PASS ?? 0) * 7.5;

  return NextResponse.json({
    users: { total: totalUsers, active7d: activeUsers7d, new30d: newUsers30d, tiers },
    jobs: {
      total: totalJobs,
      completed: completedJobs,
      failed: failedJobs,
      today: dailyJobs,
      hoursSaved: totalHoursSaved._sum.hoursSaved ?? 0,
      byPlatform: jobsByPlatform.map((p: { platform: string; _count: number }) => ({ platform: p.platform, count: p._count })),
    },
    capacity: {
      schedules: { used: activeSchedules, limit: 46 },
      accounts: { used: totalAccounts },
      dailyJobs: { used: dailyJobs, limit: 50 },
    },
    revenue: { estimatedMRR },
    waitlist: waitlistCount,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
