import { NextRequest, NextResponse } from "next/server";
import { getSession, requireActiveTier } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await requireActiveTier();
  } catch {
    return NextResponse.json({ error: "Active tier required" }, { status: 403 });
  }

  const { tier, durationDays, count } = await req.json();

  if (!tier || !durationDays) {
    return NextResponse.json({ error: "tier and durationDays required" }, { status: 400 });
  }

  const validTiers = ["STARTER", "PLUS"];
  if (!validTiers.includes(tier)) {
    return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
  }

  const qty = Math.min(Math.max(count ?? 1, 1), 5);
  const creditCost = qty * (tier === "PLUS" ? 3 : 2);

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.credits < creditCost) {
    return NextResponse.json({ error: `Need ${creditCost} credits (you have ${user?.credits ?? 0})` }, { status: 400 });
  }

  const codes: string[] = [];

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: session.user.id },
      data: { credits: { decrement: creditCost } },
    });

    for (let i = 0; i < qty; i++) {
      const code = `FRIEND-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      await tx.accessCode.create({
        data: {
          code,
          tier: tier as "STARTER" | "PLUS",
          durationDays,
          createdBy: session.user.id,
        },
      });
      codes.push(code);
    }

    await tx.activityLog.create({
      data: {
        userId: session.user.id,
        action: "FRIEND_CODES_PURCHASED",
        details: { codes, tier, durationDays, creditCost },
      },
    });
  });

  return NextResponse.json({ codes, creditCost, remainingCredits: (user.credits) - creditCost }, { status: 201 });
}
