import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  refreshAccessToken,
  fetchCourses,
  fetchAllCoursework,
  readAttachmentContents,
  generateDraft,
  humanizeDraft,
  getStyleForSubject,
} from "@/lib/classroom";
import { tryHandoff, extractLinksAndAttachments } from "@/lib/classroom-handoff";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = req.headers.get("authorization")?.replace("Bearer ", "");
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const connections = await prisma.classroomConnection.findMany({
    include: {
      user: {
        select: {
          id: true,
          classroomEnabled: true,
          tier: true,
          holidayMode: true,
          examMode: true,
        },
      },
    },
  });

  let synced = 0;
  let drafted = 0;

  for (const conn of connections) {
    if (!conn.user.classroomEnabled) continue;
    if (conn.user.holidayMode || conn.user.examMode) continue;
    if (!["STARTER", "PLUS", "EXAM_PASS"].includes(conn.user.tier)) continue;

    try {
      const accessToken = await refreshAccessToken(conn.userId);
      const courses = await fetchCourses(accessToken);

      for (const course of courses) {
        const toggle = await prisma.classroomClassToggle.findFirst({
          where: { userId: conn.userId, courseId: course.id },
        });
        if (toggle && !toggle.enabled) continue;

        const coursework = await fetchAllCoursework(accessToken, course.id);

        for (const work of coursework) {
          const dueDate = work.dueDate
            ? new Date(
                (work.dueDate as { year: number }).year,
                (work.dueDate as { month: number }).month - 1,
                (work.dueDate as { day: number }).day,
                (work.dueTime as { hours?: number })?.hours ?? 23,
                (work.dueTime as { minutes?: number })?.minutes ?? 59
              )
            : null;

          if (dueDate && dueDate < new Date()) continue;

          const existing = await prisma.classroomAssignment.findUnique({
            where: { assignmentId: work.id as string },
          });

          const { links, attachments } = extractLinksAndAttachments(
            (work.materials as unknown[]) ?? []
          );

          const record = await prisma.classroomAssignment.upsert({
            where: { assignmentId: work.id as string },
            create: {
              userId: conn.userId,
              courseId: course.id as string,
              courseName: course.name as string,
              assignmentId: work.id as string,
              title: work.title as string,
              description: (work.description as string) ?? null,
              dueDate,
              links: links.length ? JSON.parse(JSON.stringify(links)) : undefined,
              attachments: attachments.length ? JSON.parse(JSON.stringify(attachments)) : undefined,
            },
            update: {
              title: work.title as string,
              description: (work.description as string) ?? null,
              dueDate,
            },
          });
          synced++;

          if (existing) continue;

          const handoff = await tryHandoff(conn.userId, {
            id: work.id as string,
            title: work.title as string,
            description: (work.description as string) ?? null,
            courseName: course.name as string,
            links,
            attachments,
          });

          if (handoff.matched) {
            await prisma.classroomAssignment.update({
              where: { assignmentId: work.id as string },
              data: {
                status: handoff.jobId ? "HANDED_OFF" : "HANDOFF_BLOCKED",
                handoffPlatform: handoff.platform,
                handoffJobId: handoff.jobId ?? null,
                handoffReason: handoff.reason ?? null,
              },
            });
            continue;
          }

          if (!record.automationEnabled) continue;

          let attachmentContent = "";
          if (attachments.length > 0) {
            try {
              attachmentContent = await readAttachmentContents(accessToken, attachments);
            } catch {
              // keep going without it
            }
          }

          const styleData =
            (await getStyleForSubject(conn.userId, course.name as string)) ?? undefined;

          const rawDraft = await generateDraft(
            conn.userId,
            {
              id: record.id,
              title: record.title,
              description: record.description,
              rubric: record.rubric,
              courseName: record.courseName,
              links: (record.links as { url: string; title?: string }[] | null) ?? undefined,
              attachments: attachments as {
                type: string;
                url?: string;
                title?: string;
                mimeType?: string;
                driveFileId?: string;
              }[],
              attachmentContent: attachmentContent || undefined,
            },
            styleData
          );

          const humanized = await humanizeDraft(rawDraft);
          const existingDrafts = await prisma.classroomDraft.count({
            where: { assignmentId: record.id },
          });

          await prisma.classroomDraft.create({
            data: {
              assignmentId: record.id,
              content: rawDraft,
              humanizedContent: humanized !== rawDraft ? humanized : null,
              version: existingDrafts + 1,
            },
          });

          await prisma.classroomAssignment.update({
            where: { id: record.id },
            data: { status: "DRAFTED" },
          });

          drafted++;
        }
      }
    } catch {
      // one user failing shouldnt stop the rest
    }
  }

  return NextResponse.json({ synced, drafted });
}
