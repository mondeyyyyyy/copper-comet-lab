import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addMessage, getChatMessages, solveWithAI, checkSolverLimit } from "@/lib/solver";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ chatId: string }> }) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { chatId } = await params;
  const chat = await prisma.solverChat.findFirst({ where: { id: chatId, userId: session.user.id } });
  if (!chat) return NextResponse.json({ error: "Chat not found" }, { status: 404 });

  const messages = await getChatMessages(chatId);
  return NextResponse.json(messages);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ chatId: string }> }) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { chatId } = await params;
  const chat = await prisma.solverChat.findFirst({ where: { id: chatId, userId: session.user.id } });
  if (!chat) return NextResponse.json({ error: "Chat not found" }, { status: 404 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { tier: true } });
  const { ok } = await checkSolverLimit(session.user.id, user?.tier ?? "TRIAL");
  if (!ok) return NextResponse.json({ error: "Daily solver limit reached" }, { status: 429 });

  const { content, imageUrl } = await req.json();
  if (!content && !imageUrl) {
    return NextResponse.json({ error: "Message content or image required" }, { status: 400 });
  }

  await addMessage(chatId, "user", content ?? "Solve this question.", imageUrl);

  const history = await getChatMessages(chatId);
  const answer = await solveWithAI(history);

  const assistantMsg = await addMessage(chatId, "assistant", answer);

  await prisma.activityLog.create({
    data: {
      userId: session.user.id,
      action: "solver:message",
      details: { chatId },
    },
  });

  return NextResponse.json(assistantMsg);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
