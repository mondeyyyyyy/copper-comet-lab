import { NextResponse } from "next/server";
import { requireActiveTier, requireAuth } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

  const { subject, board, level, questions, answers } = await req.json();

  const qaPairs = questions.map((q: { id: number; question: string; marks: number }) => ({
    id: q.id,
    question: q.question,
    marks: q.marks,
    answer: answers?.[q.id] ?? "",
  }));

  const prompt = `You are a ${board} ${level} ${subject} examiner. Mark these answers strictly against the mark scheme. For each question return: id, aiScore (integer 0 to marks), aiFeedback (1-2 sentences, be honest about what they got wrong). Return ONLY valid JSON: {"marked":[{"id":1,"question":"...","marks":3,"aiScore":2,"aiFeedback":"..."}]}\n\nQuestions and answers:\n${JSON.stringify(qaPairs)}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.CLAUDE_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const data = await res.json();
  const text = data.content?.[0]?.text ?? "{}";
  try {
    return NextResponse.json(JSON.parse(text));
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return NextResponse.json(JSON.parse(match[0]));
    return NextResponse.json({ marked: questions });
  }
}
