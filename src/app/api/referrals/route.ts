import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const REFERRAL_CREDIT = 1.0; // £1 off next month for both parties

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { referralCode } = await req.json();
  if (!referralCode) return NextResponse.json({ error: "Referral code required" }, { status: 400 });

  if (referralCode === (await prisma.user.findUnique({ where: { id: session.user.id }, select: { referralCode: true } }))?.referralCode) {
    return NextResponse.json({ error: "Cannot refer yourself" }, { status: 400 });
  }

  const referrer = await prisma.user.findUnique({ where: { referralCode } });
  if (!referrer) return NextResponse.json({ error: "Invalid referral code" }, { status: 400 });

  // Check if already referred
  const existing = await prisma.referralCredit.findFirst({
    where: { refereeId: session.user.id },
  });
  if (existing) return NextResponse.json({ error: "Already used a referral" }, { status: 400 });

  // Credit both parties
  await prisma.$transaction([
    prisma.referralCredit.create({
      data: {
        referrerId: referrer.id,
        refereeId: session.user.id,
        amount: REFERRAL_CREDIT,
        reason: "referral",
      },
    }),
    prisma.user.update({
      where: { id: referrer.id },
      data: { credits: { increment: Math.round(REFERRAL_CREDIT * 100) } },
    }),
    prisma.user.update({
      where: { id: session.user.id },
      data: { credits: { increment: Math.round(REFERRAL_CREDIT * 100) } },
    }),
  ]);

  return NextResponse.json({ ok: true, credit: REFERRAL_CREDIT });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [given, received, user] = await Promise.all([
    prisma.referralCredit.count({ where: { referrerId: session.user.id } }),
    prisma.referralCredit.count({ where: { refereeId: session.user.id } }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { referralCode: true, credits: true },
    }),
  ]);

  return NextResponse.json({
    referralCode: user?.referralCode,
    credits: (user?.credits ?? 0) / 100,
    referralsGiven: given,
    referralsReceived: received,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
