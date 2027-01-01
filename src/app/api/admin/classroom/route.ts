import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try { await requireAdmin(); } catch { return NextResponse.json({ error: "Forbidden" }, { status: 403 }); }

  const drafts = await db.classroomDraft.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      assignment: {
        select: { title: true, courseName: true, dueDate: true, userId: true },
      },
    },
  });

  const mapped = drafts.map((d) => ({
    id: d.id,
    assignmentTitle: d.assignment.title,
    courseName: d.assignment.courseName,
    dueDate: d.assignment.dueDate,
    userId: d.assignment.userId,
    approved: d.approved,
    submittedAt: d.submittedAt,
    createdAt: d.createdAt,
    contentPreview: d.humanizedContent
      ? (d.humanizedContent as string).slice(0, 200) + "..."
      : (d.content as string).slice(0, 200) + "...",
  }));

  const stats = {
    total: await db.classroomDraft.count(),
    approved: await db.classroomDraft.count({ where: { approved: true } }),
    submitted: await db.classroomDraft.count({ where: { submittedAt: { not: null } } }),
    pending: await db.classroomDraft.count({ where: { approved: false, submittedAt: null } }),
  };

  return NextResponse.json({ drafts: mapped, stats });
}
