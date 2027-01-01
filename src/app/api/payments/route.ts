import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isExamSeason } from "@/lib/exam-season";
import { notifyNewPayment } from "@/lib/discord-webhook";

function generateReference(username: string): string {
  const short = username.slice(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CTRL-${short}-${rand}`;
}

const TIER_PRICES: Record<string, number> = {
  STARTER: 5,
  PLUS: 10,
  EXAM_PASS: 15,
};

const TIER_DURATIONS: Record<string, number> = {
  STARTER: 30,
  PLUS: 30,
  EXAM_PASS: 60,
};

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const payments = await prisma.payment.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ payments });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { tier, method } = body;
  const payMethod = method === "CASH" ? "CASH" : "BANK_TRANSFER";

  if (!tier || !TIER_PRICES[tier]) {
    return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
  }

  if (tier === "EXAM_PASS" && !isExamSeason()) {
    return NextResponse.json({ error: "Exam Pass is only available April–June" }, { status: 400 });
  }

  const existing = await prisma.payment.findFirst({
    where: { userId: session.user.id, status: "PENDING" },
  });

  if (existing) {
    return NextResponse.json({
      error: "You already have a pending payment",
      payment: existing,
    }, { status: 409 });
  }

  const reference = generateReference(session.user.name ?? session.user.email);
  const amount = TIER_PRICES[tier];
  const duration = TIER_DURATIONS[tier];

  const payment = await prisma.payment.create({
    data: {
      userId: session.user.id,
      reference,
      tier: tier as "STARTER" | "PLUS" | "EXAM_PASS",
      amount,
      duration,
      method: payMethod as "BANK_TRANSFER" | "CASH",
      expiresAt: new Date(Date.now() + (payMethod === "CASH" ? 7 * 24 : 48) * 60 * 60 * 1000),
    },
  });

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { name: true, email: true, discordId: true } });
  if (user) {
    notifyNewPayment(user, { reference, tier, amount, id: payment.id, method: payMethod }).catch(() => {});
  }

  return NextResponse.json({
    payment,
    instructions: {
      amount: `£${amount}`,
      reference: payment.reference,
      expiresIn: "48 hours",
      note: "Send the exact amount with this reference. Your account will be activated once confirmed.",
    },
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
