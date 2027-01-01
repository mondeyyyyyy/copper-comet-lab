import { NextRequest, NextResponse } from "next/server";
import { getSession, requireActiveTier, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Subscription required" }, { status: 403 }); }

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const paper = await prisma.pastPaper.findUnique({
    where: { id },
    include: { solutions: { orderBy: { questionNumber: "asc" } } },
  });

  if (!paper) return NextResponse.json({ error: "Paper not found" }, { status: 404 });

  return NextResponse.json(paper);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Subscription required" }, { status: 403 }); }

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { questionNumber, question } = await req.json();

  if (!questionNumber || !question) {
    return NextResponse.json({ error: "Question number and text required" }, { status: 400 });
  }

  const paper = await prisma.pastPaper.findUnique({ where: { id } });
  if (!paper) return NextResponse.json({ error: "Paper not found" }, { status: 404 });

  const existing = await prisma.pastPaperSolution.findUnique({
    where: { paperId_questionNumber: { paperId: id, questionNumber } },
  });

  if (existing) return NextResponse.json(existing);

  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI not configured" }, { status: 503 });

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-5-6",
      max_tokens: 4096,
      system: `You are solving a ${paper.subject} ${paper.examBoard} GCSE past paper question from ${paper.year}. Give a clear, step-by-step solution showing all working. Format the answer so a GCSE student can follow it. End with the final answer clearly marked.`,
      messages: [{ role: "user", content: question }],
    }),
  });

  if (!response.ok) {
    return NextResponse.json({ error: "AI generation failed" }, { status: 500 });
  }

  const data = await response.json();
  const solutionText = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "";

  const solution = await prisma.pastPaperSolution.create({
    data: { paperId: id, questionNumber, solution: solutionText },
  });

  return NextResponse.json(solution, { status: 201 });
}
