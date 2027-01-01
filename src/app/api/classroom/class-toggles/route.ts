import { requireAuth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAuth();
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const toggles = await prisma.classroomClassToggle.findMany({
    where: { userId: session.user.id },
  });

  return NextResponse.json({ toggles });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    await requireAuth();
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { courseId, courseName, enabled } = await req.json();

  if (!courseId || typeof enabled !== "boolean") {
    return NextResponse.json({ error: "Missing courseId or enabled" }, { status: 400 });
  }

  const toggle = await prisma.classroomClassToggle.upsert({
    where: { userId_courseId: { userId: session.user.id, courseId } },
    update: { enabled },
    create: { userId: session.user.id, courseId, courseName: courseName ?? courseId, enabled },
  });

  return NextResponse.json({ toggle });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
