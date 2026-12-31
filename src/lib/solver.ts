import { prisma } from "./db";
import { rateLimitByUser } from "./rate-limit";

const SOLVER_LIMITS: Record<string, number> = {
  TRIAL: 5,
  STARTER: 10,
  PLUS: Infinity,
  EXAM_PASS: Infinity,
};

export async function checkSolverLimit(userId: string, tier: string): Promise<{ ok: boolean; remaining: number }> {
  const dailyLimit = SOLVER_LIMITS[tier] ?? 5;
  return rateLimitByUser(userId, "solver", dailyLimit, 24 * 60 * 60 * 1000);
}

export async function createChat(userId: string) {
  return prisma.solverChat.create({ data: { userId } });
}

export async function addMessage(chatId: string, role: string, content: string, imageUrl?: string) {
  return prisma.solverMessage.create({
    data: { chatId, role, content, imageUrl },
  });
}

export async function getChatMessages(chatId: string) {
  return prisma.solverMessage.findMany({
    where: { chatId },
    orderBy: { createdAt: "asc" },
  });
}

export async function solveWithAI(messages: { role: string; content: string; imageUrl?: string | null }[]): Promise<string> {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error("Claude API key not configured");

  const claudeMessages = messages.map((m) => {
    if (m.imageUrl) {
      return {
        role: m.role === "user" ? "user" : "assistant",
        content: [
          { type: "image", source: { type: "url", url: m.imageUrl } },
          { type: "text", text: m.content || "Solve this question. Show your working clearly." },
        ],
      };
    }
    return {
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
    };
  });

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: "You are a homework solver. When given a question (text or image), solve it step by step. Show all working. Give the final answer clearly. Be accurate and thorough. If the image is a photo of a worksheet or textbook, identify every question and answer each one.",
      messages: claudeMessages,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Claude API error: ${response.status} ${err}`);
  }

  const data = await response.json();
  const textBlock = data.content?.find((b: { type: string }) => b.type === "text");
  return textBlock?.text ?? "No response generated";
}
