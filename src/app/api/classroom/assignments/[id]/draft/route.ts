import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateDraft, humanizeDraft } from "@/lib/classroom";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const assignment = await prisma.classroomAssignment.findFirst({
    where: { id, userId: session.user.id },
  });

  if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });

  if (!assignment.automationEnabled) {
    return NextResponse.json({ error: "Automation disabled for this assignment" }, { status: 403 });
  }

  const styleProfiles = await prisma.styleProfile.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 3,
  });

  const styleData = styleProfiles.length > 0 ? (styleProfiles[0].data as Record<string, unknown>) : undefined;

  const rawDraft = await generateDraft(
    session.user.id,
    {
      title: assignment.title,
      description: assignment.description,
      rubric: assignment.rubric,
      courseName: assignment.courseName,
      links: (assignment.links as { url: string; title?: string }[] | null) ?? undefined,
      attachments: (assignment.attachments as { type: string; url?: string; title?: string; mimeType?: string }[] | null) ?? undefined,
    },
    styleData,
  );

  const humanized = await humanizeDraft(rawDraft);

  const existingDrafts = await prisma.classroomDraft.count({ where: { assignmentId: id } });

  const draft = await prisma.classroomDraft.create({
    data: {
      assignmentId: id,
      content: rawDraft,
      humanizedContent: humanized !== rawDraft ? humanized : null,
      version: existingDrafts + 1,
    },
  });

  await prisma.classroomAssignment.update({
    where: { id },
    data: { status: "DRAFTED" },
  });

  await prisma.activityLog.create({
    data: {
      userId: session.user.id,
      action: "classroom:draft_generated",
      details: { assignmentId: id, version: draft.version },
    },
  });

  return NextResponse.json(draft, { status: 201 });
}
