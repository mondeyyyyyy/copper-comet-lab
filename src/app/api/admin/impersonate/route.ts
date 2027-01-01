import { requireAdmin } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim());

export async function GET(req: Request) {
  try {
    await requireAdmin();
  const session = await getServerSession(authOptions);
  if (!session?.user || !ADMIN_EMAILS.includes(session.user.email ?? "")) {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      accounts: { select: { id: true, platform: true, nickname: true } },
      jobs: { orderBy: { createdAt: "desc" }, take: 10, select: { id: true, platform: true, status: true, createdAt: true } },
      schedules: { select: { id: true, platform: true, enabled: true, dayOfWeek: true, timeOfDay: true } },
      payments: { orderBy: { createdAt: "desc" }, take: 5 },
      classroomAssignments: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      tier: user.tier,
      tierExpiresAt: user.tierExpiresAt,
      credits: user.credits,
      holidayMode: user.holidayMode,
      onboardingComplete: user.onboardingComplete,
      onboardingStep: user.onboardingStep,
      dailyJobLimit: user.dailyJobLimit,
      jobsUsedToday: user.jobsUsedToday,
      createdAt: user.createdAt,
    },
    accounts: user.accounts,
    recentJobs: user.jobs,
    schedules: user.schedules,
    recentPayments: user.payments,
    classroomAssignments: user.classroomAssignments,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
