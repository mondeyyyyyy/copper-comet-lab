import { NextResponse } from "next/server";
import { requireActiveTier, requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { predictAllGrades } from "@/lib/grade-predictor";

export async function GET() {
  try {
  const session = await requireAuth();
  await requireActiveTier();

  const scores = await db.revisionScore.findMany({
    where: { userId: session.id },
    select: { subject: true, board: true, level: true, score: true, maxScore: true, createdAt: true },
  });

  const mapped = scores.map((s) => ({
    subject: s.subject,
    board: s.board,
    level: s.level,
    score: s.score,
    maxScore: s.maxScore,
    date: s.createdAt,
  }));

  const predictions = predictAllGrades(mapped);

  return NextResponse.json({ predictions });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
