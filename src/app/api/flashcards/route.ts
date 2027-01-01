import { NextRequest, NextResponse } from "next/server";
import { requireActiveTier, requireAuth } from "@/lib/auth";
import { generateFlashcardPrompt, parseFlashcards } from "@/lib/flashcard-generator";
import Anthropic from "@anthropic-ai/sdk";

const claude = new Anthropic();

export async function POST(req: NextRequest) {
  try {
  await requireAuth();
  await requireActiveTier();

  const { subject, topic, count = 10, level = "GCSE" } = await req.json();

  if (!subject || !topic) {
    return NextResponse.json({ error: "subject and topic required" }, { status: 400 });
  }

  const prompt = generateFlashcardPrompt(subject, topic, Math.min(count, 20), level);

  const msg = await claude.messages.create({
    model: "claude-haiku-5-5",
    max_tokens: 2000,
    messages: [{ role: "user", content: prompt }],
  });

  const text = msg.content[0].type === "text" ? msg.content[0].text : "";
  const cards = parseFlashcards(text, subject, topic);

  return NextResponse.json({ cards });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
