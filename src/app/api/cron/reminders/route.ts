import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { eventBus } from "@/lib/events";

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization") || req.headers.get("x-cron-secret");
  if (cronSecret && authHeader !== `Bearer ${cronSecret}` && authHeader !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const upcoming = await prisma.calendarEvent.findMany({
    where: {
      dueDate: { gte: now, lte: tomorrow },
    },
    include: { user: { select: { id: true, theme: true } } },
  });

  let sent = 0;
  for (const event of upcoming) {
    const prefs = (event.user.theme as Record<string, unknown>)?.notificationPrefs as Record<string, Record<string, boolean>> | undefined;
    const shouldNotify = prefs?.deadlineReminder?.website !== false;

    if (shouldNotify) {
      const hoursLeft = Math.round((event.dueDate.getTime() - now.getTime()) / (60 * 60 * 1000));
      eventBus.publish(`user:${event.userId}`, {
        type: "deadline_reminder",
        data: { title: event.title, platform: event.platform, dueDate: event.dueDate.toISOString(), hoursLeft },
      });
      sent++;
    }
  }

  return NextResponse.json({ checked: upcoming.length, sent });
}
