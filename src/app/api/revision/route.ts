import { NextRequest, NextResponse } from "next/server";
import { getSession, requireActiveTier, requireAuth } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Subscription required" }, { status: 403 }); }

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { subject, topic, examBoard } = await req.json();
  if (!subject || !topic) {
    return NextResponse.json({ error: "Subject and topic required" }, { status: 400 });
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
      max_tokens: 4096,
      system: `You are a GCSE revision guide writer${examBoard ? ` for ${examBoard}` : ""}. Create a concise, student-friendly revision guide. Use clear headings, bullet points, key definitions, worked examples where relevant, and exam tips. Keep it focused and practical. this is for revision, not a textbook. End with 5 quick-fire practice questions with answers.`,
      messages: [{ role: "user", content: `Write a GCSE revision guide for: ${subject} - ${topic}` }],
    }),
  });

  if (!response.ok) {
    return NextResponse.json({ error: "Generation failed" }, { status: 500 });
  }

  const data = await response.json();
  const content = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "";

  return NextResponse.json({ subject, topic, examBoard, content });
}
