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
    select: { tier: true, tierExpiresAt: true, credits: true },
  });

  const passes = await prisma.accessCode.findMany({
    where: { type: "SEASONAL", redeemedById: session.user.id },
    orderBy: { redeemedAt: "desc" },
    select: { code: true, tier: true, durationDays: true, redeemedAt: true },
  });

  return NextResponse.json({
    currentTier: user?.tier,
    expiresAt: user?.tierExpiresAt,
    credits: user?.credits,
    passHistory: passes,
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

  const { code } = await req.json();
  if (!code) return NextResponse.json({ error: "Code required" }, { status: 400 });

  const accessCode = await prisma.accessCode.findUnique({
    where: { code: code.toUpperCase() },
  });

  if (!accessCode) return NextResponse.json({ error: "Invalid code" }, { status: 404 });
  if (accessCode.type !== "SEASONAL") return NextResponse.json({ error: "Not a seasonal pass" }, { status: 400 });
  if (accessCode.uses >= accessCode.maxUses) return NextResponse.json({ error: "Pass fully redeemed" }, { status: 400 });
  if (accessCode.expiresAt && accessCode.expiresAt < new Date()) return NextResponse.json({ error: "Pass expired" }, { status: 400 });

  const newExpiry = new Date();
  newExpiry.setDate(newExpiry.getDate() + accessCode.durationDays);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: session.user.id },
      data: { tier: accessCode.tier, tierExpiresAt: newExpiry },
    }),
    prisma.accessCode.update({
      where: { id: accessCode.id },
      data: { uses: { increment: 1 }, redeemedAt: new Date(), redeemedById: session.user.id },
    }),
    prisma.activityLog.create({
      data: {
        userId: session.user.id,
        action: "SEASONAL_PASS_REDEEMED",
        details: { code: accessCode.code, tier: accessCode.tier, durationDays: accessCode.durationDays },
      },
    }),
  ]);

  return NextResponse.json({
    tier: accessCode.tier,
    expiresAt: newExpiry,
    durationDays: accessCode.durationDays,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
