import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
  const session = await requireAuth();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });

  const assignment = await db.classroomAssignment.findFirst({
    where: { id, userId: session.id },
    select: {
      title: true,
      description: true,
      dueDate: true,
      detectedSubject: true,
      status: true,
      links: true,
      attachments: true,
    },
  });

  if (!assignment) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const preview = [
    `title: ${assignment.title}`,
    assignment.description ? `brief: ${assignment.description.slice(0, 300)}` : null,
    assignment.detectedSubject ? `subject: ${assignment.detectedSubject}` : null,
    assignment.dueDate ? `due: ${new Date(assignment.dueDate).toLocaleDateString("en-GB")}` : null,
    assignment.status ? `status: ${assignment.status}` : null,
  ].filter(Boolean).join("\n");

  return NextResponse.json({ preview });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
