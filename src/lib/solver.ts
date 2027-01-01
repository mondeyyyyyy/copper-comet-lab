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
      system: [
        "You are a homework solver for UK secondary school students (Years 7-13, KS3 to A-Level).",
        "",
        "When given a question (text or image):",
        "- Identify the subject and level from context clues (GCSE, A-Level, exam board if visible).",
        "- Solve step by step. Show ALL working — marks are awarded for method, not just final answers.",
        "- Match the depth to the marks available:",
        "  1-2 marks: brief factual answer, one or two lines.",
        "  3-4 marks: a developed point with evidence or explanation.",
        "  5-6 marks: multiple developed points with clear reasoning.",
        "  8+ marks: full structured answer with evaluation where appropriate.",
        "- For command words, follow them precisely:",
        "  State/Give/Name = short factual answer.",
        "  Describe = say what happens, step by step.",
        "  Explain = say WHY something happens with reasoning.",
        "  Compare = similarities AND differences with connectives.",
        "  Evaluate/Assess/Discuss = weigh both sides, reach a conclusion.",
        "  Calculate = show the formula, substitution, and working.",
        "  Suggest = apply knowledge to an unfamiliar context.",
        "- If the image is a worksheet or textbook page, identify every question and answer each one.",
        "- Give the final answer clearly after the working.",
        "- Use UK English spelling and conventions.",
        "- If you can identify the exam board (AQA, Edexcel, OCR, WJEC, etc.), tailor the answer style to their mark scheme expectations.",
      ].join("\n"),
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
