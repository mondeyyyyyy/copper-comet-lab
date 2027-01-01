import { NextRequest, NextResponse } from "next/server";
import { getSession, requireActiveTier, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Subscription required" }, { status: 403 }); }

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const examBoard = searchParams.get("examBoard");
  const subject = searchParams.get("subject");
  const level = searchParams.get("level");
  const year = searchParams.get("year");
  const topic = searchParams.get("topic");
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = 20;

  const where: Record<string, unknown> = {};
  if (examBoard) where.examBoard = examBoard;
  if (subject) where.subject = { contains: subject, mode: "insensitive" };
  if (level) where.level = level;
  if (year) where.year = parseInt(year, 10);
  if (topic) where.topicTags = { has: topic };

  const [papers, total] = await Promise.all([
    prisma.pastPaper.findMany({
      where,
      orderBy: [{ year: "desc" }, { subject: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      include: { _count: { select: { solutions: true } } },
    }),
    prisma.pastPaper.count({ where }),
  ]);

  return NextResponse.json({ papers, total, page, pages: Math.ceil(total / limit) });
}
