import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try {
  const session = await requireAuth();

  const entries = await db.timetableEntry.findMany({
    where: { userId: session.id },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });

  return NextResponse.json({ entries });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
  const session = await requireAuth();
  const body = await req.json();
  const { dayOfWeek, startTime, endTime, subject, teacher, room } = body;

  if (dayOfWeek === undefined || !startTime || !subject) {
    return NextResponse.json({ error: "day, time and subject are required" }, { status: 400 });
  }

  const entry = await db.timetableEntry.create({
    data: {
      userId: session.id,
      dayOfWeek: Number(dayOfWeek),
      startTime,
      endTime: endTime ?? null,
      subject,
      teacher: teacher ?? null,
      room: room ?? null,
    },
  });

  return NextResponse.json({ entry }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
  const session = await requireAuth();
  const { id } = await req.json();

  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await db.timetableEntry.deleteMany({ where: { id, userId: session.id } });
  return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
