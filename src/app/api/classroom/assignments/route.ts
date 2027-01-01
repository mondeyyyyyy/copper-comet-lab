import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { refreshAccessToken, fetchCourses, fetchAllCoursework } from "@/lib/classroom";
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
      const coursework = await fetchAllCoursework(accessToken, course.id);

      for (const work of coursework) {
        const wId = work.id as string;
        const wTitle = work.title as string;
        const wDesc = (work.description as string) ?? null;
        const cId = course.id as string;
        const cName = course.name as string;
        const dd = work.dueDate as { year: number; month: number; day: number } | undefined;
        const dt = work.dueTime as { hours?: number; minutes?: number } | undefined;
        const dueDate = dd
          ? new Date(dd.year, dd.month - 1, dd.day, dt?.hours ?? 23, dt?.minutes ?? 59)
          : null;

        const { links, attachments } = extractLinksAndAttachments((work.materials as unknown[]) ?? []);

        await prisma.classroomAssignment.upsert({
          where: { assignmentId: wId },
          create: {
            userId: session.user.id,
            courseId: cId,
            courseName: cName,
            assignmentId: wId,
            title: wTitle,
            description: wDesc,
            dueDate,
            links: links.length ? JSON.parse(JSON.stringify(links)) : undefined,
            attachments: attachments.length ? JSON.parse(JSON.stringify(attachments)) : undefined,
          },
          update: {
            title: wTitle,
            description: wDesc,
            dueDate,
            links: links.length ? JSON.parse(JSON.stringify(links)) : undefined,
            attachments: attachments.length ? JSON.parse(JSON.stringify(attachments)) : undefined,
          },
        });

        const handoff = await tryHandoff(session.user.id, {
          id: wId,
          title: wTitle,
          description: wDesc,
          courseName: cName,
          links,
          attachments,
        });

        if (handoff.matched) {
          await prisma.classroomAssignment.update({
            where: { assignmentId: wId },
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
            where: { id: `classroom-${wId}` },
            create: {
              id: `classroom-${wId}`,
              userId: session.user.id,
              title: `${cName}: ${wTitle}`,
              source: "CLASSROOM",
              sourceId: wId,
              dueDate,
            },
            update: { title: `${cName}: ${wTitle}`, dueDate },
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
