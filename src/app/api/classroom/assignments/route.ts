import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { refreshAccessToken, fetchCourses, fetchCoursework } from "@/lib/classroom";
import { tryHandoff, extractLinksAndAttachments } from "@/lib/classroom-handoff";

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { classroomEnabled: true },
  });

  if (!user?.classroomEnabled) {
    return NextResponse.json({ error: "Classroom automation is disabled" }, { status: 403 });
  }

  const conn = await prisma.classroomConnection.findUnique({ where: { userId: session.user.id } });
  if (!conn) return NextResponse.json({ error: "Google Classroom not connected" }, { status: 400 });

  try {
    const accessToken = await refreshAccessToken(session.user.id);
    const courses = await fetchCourses(accessToken);

    for (const course of courses) {
      const coursework = await fetchCoursework(accessToken, course.id);

      for (const work of coursework) {
        const dueDate = work.dueDate
          ? new Date(work.dueDate.year, work.dueDate.month - 1, work.dueDate.day, work.dueTime?.hours ?? 23, work.dueTime?.minutes ?? 59)
          : null;

        const { links, attachments } = extractLinksAndAttachments(work.materials ?? []);

        await prisma.classroomAssignment.upsert({
          where: { assignmentId: work.id },
          create: {
            userId: session.user.id,
            courseId: course.id,
            courseName: course.name,
            assignmentId: work.id,
            title: work.title,
            description: work.description ?? null,
            dueDate,
            links: links.length ? JSON.parse(JSON.stringify(links)) : undefined,
            attachments: attachments.length ? JSON.parse(JSON.stringify(attachments)) : undefined,
          },
          update: {
            title: work.title,
            description: work.description ?? null,
            dueDate,
            links: links.length ? JSON.parse(JSON.stringify(links)) : undefined,
            attachments: attachments.length ? JSON.parse(JSON.stringify(attachments)) : undefined,
          },
        });

        const handoff = await tryHandoff(session.user.id, {
          id: work.id,
          title: work.title,
          description: work.description ?? null,
          courseName: course.name,
          links,
          attachments,
        });

        if (handoff.matched) {
          await prisma.classroomAssignment.update({
            where: { assignmentId: work.id },
            data: {
              status: handoff.jobId ? "HANDED_OFF" : "HANDOFF_BLOCKED",
              handoffPlatform: handoff.platform,
              handoffJobId: handoff.jobId ?? null,
              handoffReason: handoff.reason ?? null,
            },
          });
        }

        if (dueDate) {
          await prisma.calendarEvent.upsert({
            where: { id: `classroom-${work.id}` },
            create: {
              id: `classroom-${work.id}`,
              userId: session.user.id,
              title: `${course.name}: ${work.title}`,
              source: "CLASSROOM",
              sourceId: work.id,
              dueDate,
            },
            update: { title: `${course.name}: ${work.title}`, dueDate },
          });
        }
      }
    }

    const assignments = await prisma.classroomAssignment.findMany({
      where: { userId: session.user.id },
      orderBy: { dueDate: "asc" },
      include: { drafts: { orderBy: { version: "desc" }, take: 1 } },
    });

    return NextResponse.json(assignments);
  } catch (err) {
    return NextResponse.json({ error: `Classroom sync failed: ${(err as Error).message}` }, { status: 500 });
  }
}
