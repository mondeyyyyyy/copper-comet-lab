import { requireAuth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  try {
    await requireAuth();
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { paperId, questionNumber, rating } = await req.json();

  if (!paperId || !rating || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Invalid rating" }, { status: 400 });
  }

  if (questionNumber) {
    const q = await prisma.pastPaperQuestion.findFirst({
      where: { paperId, questionNumber },
    });
    if (!q) return NextResponse.json({ error: "Question not found" }, { status: 404 });

    const newVotes = q.difficultyVotes + 1;
    const newDifficulty = ((q.difficulty ?? 0) * q.difficultyVotes + rating) / newVotes;

    await prisma.pastPaperQuestion.update({
      where: { id: q.id },
      data: { difficulty: newDifficulty, difficultyVotes: newVotes },
    });

    return NextResponse.json({ difficulty: newDifficulty, votes: newVotes });
  }

  const paper = await prisma.pastPaper.findUnique({ where: { id: paperId } });
  if (!paper) return NextResponse.json({ error: "Paper not found" }, { status: 404 });

  const newVotes = paper.difficultyVotes + 1;
  const newDifficulty = ((paper.difficulty ?? 0) * paper.difficultyVotes + rating) / newVotes;

  await prisma.pastPaper.update({
    where: { id: paperId },
    data: { difficulty: newDifficulty, difficultyVotes: newVotes },
  });

  return NextResponse.json({ difficulty: newDifficulty, votes: newVotes });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
