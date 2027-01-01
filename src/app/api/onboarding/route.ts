import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try {
  const session = await requireAuth();
  const user = await db.user.findUnique({
    where: { id: session.id },
    select: {
      onboardingComplete: true,
      onboardingStep: true,
      yearGroup: true,
      examBoard: true,
      spagLevel: true,
      textbooks: true,
    },
  });
  return NextResponse.json({ onboarding: user });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
  const session = await requireAuth();
  const body = await req.json();
  const { step, yearGroup, examBoard, spagLevel, textbooks } = body;

  const data: Record<string, unknown> = {};

  if (step !== undefined) data.onboardingStep = Number(step);

  if (yearGroup !== undefined) {
    const yg = Number(yearGroup);
    if (yg >= 7 && yg <= 13) data.yearGroup = yg;
  }

  if (examBoard !== undefined) {
    const valid = ["AQA", "Edexcel", "OCR", "WJEC", "Eduqas", "CCEA", "SQA", "CIE"];
    if (valid.includes(examBoard)) data.examBoard = examBoard;
  }

  if (spagLevel !== undefined) {
    const sl = Number(spagLevel);
    if (sl >= 1 && sl <= 5) data.spagLevel = sl;
  }

  if (textbooks !== undefined && typeof textbooks === "object") {
    data.textbooks = textbooks;
  }

  if (step === "complete") {
    data.onboardingComplete = true;
    data.onboardingStep = 4;
  }

  const user = await db.user.update({
    where: { id: session.id },
    data: data as never,
    select: {
      onboardingComplete: true,
      onboardingStep: true,
      yearGroup: true,
      examBoard: true,
      spagLevel: true,
      textbooks: true,
    },
  });

  return NextResponse.json({ onboarding: user });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
