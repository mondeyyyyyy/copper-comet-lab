import { NextResponse } from "next/server";
import { requireActiveTier, requireAuth } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

  const { subject, board, level, questionCount = 5 } = await req.json();
  if (!subject || !board) return NextResponse.json({ error: "Missing subject or board" }, { status: 400 });

  const prompt = `Generate ${questionCount} ${level} ${board} ${subject} exam-style questions. For each question return: id (1-${questionCount}), question text, and marks (between 1 and 6). Return ONLY valid JSON: {"questions":[{"id":1,"question":"...","marks":3}]}. Make them realistic exam questions that would appear on a real ${board} ${level} ${subject} paper.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.CLAUDE_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const data = await res.json();
  const text = data.content?.[0]?.text ?? "{}";
  try {
    const parsed = JSON.parse(text);
    return NextResponse.json(parsed);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return NextResponse.json(JSON.parse(match[0]));
    return NextResponse.json({ questions: [] });
  }
}
