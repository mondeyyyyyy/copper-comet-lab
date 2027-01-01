import { NextResponse } from "next/server";
import { getSession, requireActiveTier, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createChat, checkSolverLimit } from "@/lib/solver";

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const chats = await prisma.solverChat.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      messages: { take: 1, orderBy: { createdAt: "asc" }, select: { content: true } },
    },
  });

  return NextResponse.json(
    chats.map((c) => ({
      id: c.id,
      preview: c.messages[0]?.content?.slice(0, 100) ?? "New chat",
      createdAt: c.createdAt,
    }))
  );
}

export async function POST() {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Subscription required" }, { status: 403 }); }

  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { tier: true } });
  const { ok, remaining } = await checkSolverLimit(session.user.id, user?.tier ?? "TRIAL");
  if (!ok) {
    return NextResponse.json({ error: "Daily solver limit reached", remaining: 0 }, { status: 429 });
  }

  const chat = await createChat(session.user.id);
  return NextResponse.json({ id: chat.id, remaining }, { status: 201 });
}
