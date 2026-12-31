import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { action, accessToken } = await req.json();

  if (action === "sync") {
    if (!accessToken) return NextResponse.json({ error: "Google access token required" }, { status: 400 });

    const events = await prisma.calendarEvent.findMany({
      where: {
        userId: session.user.id,
        dueDate: { gte: new Date() },
      },
      orderBy: { dueDate: "asc" },
      take: 50,
    });

    const results = { synced: 0, failed: 0, errors: [] as string[] };

    for (const event of events) {
      if (!event.dueDate) continue;

      const gcalEvent = {
        summary: `[Contrail] ${event.title}`,
        description: `Platform: ${event.platform ?? "General"}\nSource: ${event.source}\n\nManaged by Contrail`,
        start: {
          dateTime: event.dueDate.toISOString(),
          timeZone: "Europe/London",
        },
        end: {
          dateTime: new Date(event.dueDate.getTime() + 3600000).toISOString(),
          timeZone: "Europe/London",
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: "popup", minutes: 60 },
            { method: "popup", minutes: 1440 },
          ],
        },
      };

      try {
        const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(gcalEvent),
        });

        if (res.ok) {
          const created = await res.json();
          await prisma.calendarEvent.update({
            where: { id: event.id },
            data: { googleEventId: created.id },
          });
          results.synced++;
        } else {
          const err = await res.text();
          results.failed++;
          results.errors.push(`${event.title}: ${err}`);
        }
      } catch (e) {
        results.failed++;
        results.errors.push(`${event.title}: ${e instanceof Error ? e.message : "unknown"}`);
      }
    }

    return NextResponse.json(results);
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
