import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      tier: true,
      tierExpiresAt: true,
      trialUsed: true,
      referralCode: true,
      credits: true,
      holidayMode: true,
      examMode: true,
      twoFactorEnabled: true,
      onboardingComplete: true,
      theme: true,
      classroomEnabled: true,
      discordId: true,
      yearGroup: true,
      examBoard: true,
      spagLevel: true,
      textbooks: true,
      createdAt: true,
    },
  });

  return NextResponse.json(user);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const allowedFields = ["name", "holidayMode", "examMode", "classroomEnabled", "onboardingComplete", "theme", "yearGroup", "examBoard", "spagLevel", "textbooks"];
  const updates: Record<string, unknown> = {};

  for (const field of allowedFields) {
    if (field in body) updates[field] = body[field];
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: updates,
    select: {
      id: true,
      name: true,
      holidayMode: true,
      examMode: true,
      classroomEnabled: true,
      onboardingComplete: true,
      theme: true,
      yearGroup: true,
      examBoard: true,
      spagLevel: true,
      textbooks: true,
    },
  });

  return NextResponse.json(user);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export { PATCH as PUT };
