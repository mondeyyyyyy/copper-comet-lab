import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const assignment = await prisma.classroomAssignment.findFirst({
    where: { id, userId: session.user.id },
  });

  if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });

  await prisma.classroomAssignment.update({
    where: { id },
    data: { status: "APPROVED" },
  });

  await prisma.activityLog.create({
    data: {
      userId: session.user.id,
      action: "classroom:draft_approved",
      details: { assignmentId: id },
    },
  });

  return NextResponse.json({ status: "APPROVED" });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  await prisma.classroomAssignment.update({
    where: { id },
    data: { status: "DISMISSED" },
  });

  return NextResponse.json({ status: "DISMISSED" });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
