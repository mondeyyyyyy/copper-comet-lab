import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;

  const [user, accounts, jobs, schedules, activity, answers, referrals] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true, name: true, tier: true, tierExpiresAt: true,
        credits: true, holidayMode: true, classroomEnabled: true,
        createdAt: true, referralCode: true,
      },
    }),
    prisma.connectedAccount.findMany({
      where: { userId },
      select: { platform: true, nickname: true, createdAt: true },
    }),
    prisma.job.findMany({
      where: { userId },
      select: { platform: true, task: true, status: true, hoursSaved: true, createdAt: true, completedAt: true },
    }),
    prisma.schedule.findMany({
      where: { userId },
      select: { platform: true, dayOfWeek: true, timeOfDay: true, enabled: true, task: true },
    }),
    prisma.activityLog.findMany({
      where: { userId },
      select: { action: true, details: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
    prisma.answerMemory.findMany({
      where: { userId },
      select: { platform: true, questionText: true, answer: true, createdAt: true },
    }),
    prisma.referralCredit.findMany({
      where: { OR: [{ referrerId: userId }, { refereeId: userId }] },
      select: { amount: true, reason: true, createdAt: true },
    }),
  ]);

  const exportData = {
    exportedAt: new Date().toISOString(),
    profile: user,
    connectedAccounts: accounts,
    jobs,
    schedules,
    activityLog: activity,
    answerMemory: answers,
    referrals,
  };

  return new Response(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="contrail-export-${new Date().toISOString().split("T")[0]}.json"`,
    },
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
