import { NextResponse } from "next/server";
import { requireAuth, requireActiveTier } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST() {
  const session = await requireAuth();
  await requireActiveTier();

  const overdue = await db.classroomAssignment.findMany({
    where: {
      userId: session.id,
      status: "PENDING",
      dueDate: { lte: new Date(Date.now() + 72 * 60 * 60 * 1000) },
    },
    orderBy: { dueDate: "asc" },
  });

  if (overdue.length === 0) {
    return NextResponse.json({ message: "nothing to catch up on", queued: 0 });
  }

  let queued = 0;
  for (const assignment of overdue) {
    await db.classroomAssignment.update({
      where: { id: assignment.id },
      data: { status: "HANDED_OFF" },
    });
    queued++;
  }

  return NextResponse.json({
    message: `queued ${queued} assignments`,
    queued,
    assignments: overdue.map((a) => ({ id: a.id, title: a.title, dueDate: a.dueDate })),
  });
}

export async function GET() {
  const session = await requireAuth();

  const overdue = await db.classroomAssignment.findMany({
    where: {
      userId: session.id,
      status: "PENDING",
      dueDate: { lte: new Date(Date.now() + 72 * 60 * 60 * 1000) },
    },
    orderBy: { dueDate: "asc" },
    select: { id: true, title: true, dueDate: true, handoffPlatform: true },
  });

  return NextResponse.json({ count: overdue.length, assignments: overdue });
}
