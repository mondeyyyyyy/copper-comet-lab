import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { analyzeStyle } from "@/lib/classroom";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const profiles = await prisma.styleProfile.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(profiles);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { text, source, subject } = await req.json();
  if (!text || text.length < 100) {
    return NextResponse.json({ error: "Need at least 100 characters to analyze style" }, { status: 400 });
  }

  const styleData = await analyzeStyle(text);

  const validSource = source === "pasted" ? "PASTED" : source === "classroom" ? "CLASSROOM" : "SUBMISSION";
  const profile = await prisma.styleProfile.create({
    data: {
      userId: session.user.id,
      source: validSource,
      subject: subject ?? null,
      data: styleData as Record<string, string | number | boolean | string[]>,
    },
  });

  return NextResponse.json(profile, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
