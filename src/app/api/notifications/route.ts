import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const DEFAULT_PREFS = {
  jobComplete: { website: true, discord: true },
  jobFailed: { website: true, discord: true },
  scheduleRun: { website: true, discord: false },
  deadlineReminder: { website: true, discord: true },
  weeklyReport: { website: true, discord: false },
  classroomDraft: { website: true, discord: true },
  capacityAlert: { website: true, discord: true },
};

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { theme: true },
  });

  const stored = (user?.theme as Record<string, unknown>)?.notificationPrefs;
  return NextResponse.json(stored ?? DEFAULT_PREFS);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const prefs = await req.json();

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { theme: true },
  });

  const existing = (user?.theme as Record<string, unknown>) ?? {};
  await prisma.user.update({
    where: { id: session.user.id },
    data: { theme: { ...existing, notificationPrefs: prefs } },
  });

  return NextResponse.json(prefs);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
