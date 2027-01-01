import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const userId = session.user.id;

  const [jobs, assignments, stats] = await Promise.all([
    prisma.job.aggregate({
      where: { userId, status: "COMPLETED" },
      _count: true,
      _sum: { hoursSaved: true },
      _avg: { progress: true },
    }),
    prisma.classroomAssignment.count({ where: { userId, status: "APPROVED" } }),
    prisma.userStats.findUnique({ where: { userId } }),
  ]);

  const totalCompleted = (jobs._count ?? 0) + assignments;
  const totalHoursSaved = jobs._sum.hoursSaved ?? 0;

  const recentJobs = await prisma.job.findMany({
    where: { userId, status: "COMPLETED" },
    orderBy: { completedAt: "desc" },
    take: 10,
    select: { completedAt: true, startedAt: true },
  });

  let avgTurnaroundMin: number | null = null;
  if (recentJobs.length > 0) {
    const turnarounds = recentJobs
      .filter((j) => j.startedAt && j.completedAt)
      .map((j) => (j.completedAt!.getTime() - j.startedAt!.getTime()) / 60000);
    if (turnarounds.length > 0) {
      avgTurnaroundMin = turnarounds.reduce((a, b) => a + b, 0) / turnarounds.length;
    }
  }

  await prisma.userStats.upsert({
    where: { userId },
    update: { jobsCompleted: totalCompleted, hoursSaved: totalHoursSaved, avgTurnaround: avgTurnaroundMin },
    create: { userId, jobsCompleted: totalCompleted, hoursSaved: totalHoursSaved, avgTurnaround: avgTurnaroundMin },
  });

  return NextResponse.json({
    jobsCompleted: totalCompleted,
    hoursSaved: Math.round(totalHoursSaved * 10) / 10,
    avgTurnaroundMinutes: avgTurnaroundMin ? Math.round(avgTurnaroundMin) : null,
    streakDays: stats?.streakDays ?? 0,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
