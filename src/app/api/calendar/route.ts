import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const start = searchParams.get("start");
  const end = searchParams.get("end");

  const where: Record<string, unknown> = { userId: session.user.id };
  if (start && end) {
    where.dueDate = { gte: new Date(start), lte: new Date(end) };
  }

  const events = await prisma.calendarEvent.findMany({
    where,
    orderBy: { dueDate: "asc" },
  });

  return NextResponse.json(events);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { title, dueDate, platform, color } = await req.json();
  if (!title || !dueDate) {
    return NextResponse.json({ error: "Title and due date required" }, { status: 400 });
  }

  const event = await prisma.calendarEvent.create({
    data: {
      userId: session.user.id,
      title,
      source: "MANUAL",
      dueDate: new Date(dueDate),
      platform: platform ?? null,
      color: color ?? null,
    },
  });

  return NextResponse.json(event, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
