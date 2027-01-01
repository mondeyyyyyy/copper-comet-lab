import { NextRequest, NextResponse } from "next/server";
import { getSession, requireActiveTier, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Subscription required" }, { status: 403 }); }

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { tier: true } });
  if (user?.tier !== "PLUS") {
    return NextResponse.json({ error: "Exam predictor is Pro only" }, { status: 403 });
  }

  const { examBoard, subject } = await req.json();
  if (!examBoard || !subject) {
    return NextResponse.json({ error: "Exam board and subject required" }, { status: 400 });
  }

  const papers = await prisma.pastPaper.findMany({
    where: { examBoard, subject: { contains: subject, mode: "insensitive" } },
    orderBy: { year: "desc" },
    take: 10,
    select: { year: true, topicTags: true },
  });

  if (papers.length < 3) {
    return NextResponse.json({ error: "Not enough past paper data to predict" }, { status: 400 });
  }

  const topicFrequency: Record<string, number[]> = {};
  for (const paper of papers) {
    for (const tag of paper.topicTags) {
      if (!topicFrequency[tag]) topicFrequency[tag] = [];
      topicFrequency[tag].push(paper.year);
    }
  }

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
      max_tokens: 2048,
      system: "You are a GCSE exam prediction engine. Analyze topic frequency patterns from past papers and predict which topics are most likely to appear in the next exam. Be specific and actionable. Format as JSON with: predictions (array of {topic, likelihood: high/medium/low, reasoning, lastAppeared}), focusAreas (top 5 topics to revise), avoidTopics (recently tested, less likely to repeat).",
      messages: [{
        role: "user",
        content: `Predict the next ${examBoard} ${subject} GCSE paper based on these past paper topic patterns:\n\n${JSON.stringify(topicFrequency, null, 2)}\n\nYears covered: ${papers.map((p) => p.year).join(", ")}`,
      }],
    }),
  });

  if (!response.ok) {
    return NextResponse.json({ error: "Prediction failed" }, { status: 500 });
  }

  const data = await response.json();
  const text = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "{}";

  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const prediction = jsonMatch ? JSON.parse(jsonMatch[0]) : { raw: text };
    return NextResponse.json({ examBoard, subject, papersAnalyzed: papers.length, ...prediction });
  } catch {
    return NextResponse.json({ examBoard, subject, papersAnalyzed: papers.length, raw: text });
  }
}
