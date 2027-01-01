import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { credits: true, tier: true, tierExpiresAt: true },
  });

  const history = await prisma.accessCode.findMany({
    where: { redeemedById: session.user.id, type: "CREDIT" },
    orderBy: { redeemedAt: "desc" },
    select: { code: true, creditAmount: true, redeemedAt: true },
  });

  const referralCredits = await prisma.referralCredit.findMany({
    where: { referrerId: session.user.id },
    orderBy: { createdAt: "desc" },
    select: { amount: true, createdAt: true },
  });

  return NextResponse.json({
    balance: user?.credits ?? 0,
    tier: user?.tier,
    tierExpiresAt: user?.tierExpiresAt,
    creditHistory: history,
    referralCredits,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { action, amount } = await req.json();

  if (action === "use") {
    if (!amount || amount <= 0) return NextResponse.json({ error: "Invalid amount" }, { status: 400 });

    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (!user || user.credits < amount) {
      return NextResponse.json({ error: "Insufficient credits" }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: { credits: { decrement: amount } },
    });

    await prisma.activityLog.create({
      data: { userId: session.user.id, action: "CREDITS_USED", details: { amount } },
    });

    return NextResponse.json({ balance: user.credits - amount });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
