import { requireAuth } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");

  if (!token) return new Response("Missing token", { status: 401 });

  const user = await prisma.user.findFirst({
    where: { referralCode: token },
    select: { id: true },
  });

  if (!user) return new Response("Invalid token", { status: 401 });

  const events = await prisma.calendarEvent.findMany({
    where: { userId: user.id, dueDate: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
    orderBy: { dueDate: "asc" },
  });

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Contrail//Homework Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Contrail Homework",
  ];

  for (const event of events) {
    const dtStart = event.dueDate.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const uid = `${event.id}@getdelta.uk`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTART:${dtStart}`,
      `SUMMARY:${escapeIcal(event.title)}`,
      event.platform ? `DESCRIPTION:Platform: ${event.platform}` : "",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");

  return new Response(lines.filter(Boolean).join("\r\n"), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": "attachment; filename=contrail-homework.ics",
    },
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

function escapeIcal(text: string): string {
  return text.replace(/[\\;,\n]/g, (c) => {
    if (c === "\n") return "\\n";
    return `\\${c}`;
  });
}
