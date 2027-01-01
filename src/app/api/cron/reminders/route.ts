import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { eventBus } from "@/lib/events";
import { verifyCronSecret } from "@/lib/cron-auth";
import { notifyDueDateWarning } from "@/lib/email";



export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  let sent = 0;

  // Calendar events
  const calendarEvents = await prisma.calendarEvent.findMany({
    where: { dueDate: { gte: now, lte: tomorrow } },
    include: { user: { select: { id: true, theme: true, discordId: true } } },
  });

  for (const event of calendarEvents) {
    const prefs = (event.user.theme as Record<string, unknown>)?.notificationPrefs as Record<string, Record<string, boolean>> | undefined;
    if (prefs?.deadlineReminder?.website === false) continue;

    const hoursLeft = Math.round((event.dueDate.getTime() - now.getTime()) / (60 * 60 * 1000));
    eventBus.publish(`user:${event.userId}`, {
      type: "deadline_reminder",
      data: { title: event.title, platform: event.platform, dueDate: event.dueDate.toISOString(), hoursLeft },
    });
    notifyDueDateWarning(event.userId, event.platform ?? "calendar", event.dueDate.toISOString()).catch(() => {});
    sent++;
  }

  // Classroom assignments due within 24h that are still pending or drafted
  const classroomDue = await prisma.classroomAssignment.findMany({
    where: {
      dueDate: { gte: now, lte: tomorrow },
      status: { in: ["PENDING", "DRAFTED"] },
    },
    include: { user: { select: { id: true, discordId: true } } },
  });

  // Deduplicate via ActivityLog: only remind once per assignment per 24h
  const recentReminders = await prisma.activityLog.findMany({
    where: {
      createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      action: "CLASSROOM_DEADLINE_REMINDER",
    },
    select: { details: true },
  });
  const alreadyReminded = new Set(
    recentReminders
      .map((n) => (n.details as Record<string, string>)?.assignmentId)
      .filter(Boolean),
  );

  for (const assignment of classroomDue) {
    if (alreadyReminded.has(assignment.id)) continue;

    const hoursLeft = assignment.dueDate
      ? Math.round((assignment.dueDate.getTime() - now.getTime()) / (60 * 60 * 1000))
      : 0;

    await prisma.activityLog.create({
      data: {
        userId: assignment.userId,
        action: "CLASSROOM_DEADLINE_REMINDER",
        details: { assignmentId: assignment.id, title: assignment.title, hoursLeft },
      },
    });

    eventBus.publish(`user:${assignment.userId}`, {
      type: "classroom_deadline",
      data: {
        assignmentId: assignment.id,
        title: assignment.title,
        subject: assignment.detectedSubject,
        status: assignment.status,
        dueDate: assignment.dueDate?.toISOString(),
        hoursLeft,
      },
    });
    sent++;
  }

  return NextResponse.json({
    checked: calendarEvents.length + classroomDue.length,
    sent,
    breakdown: { calendar: calendarEvents.length, classroom: classroomDue.length },
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
