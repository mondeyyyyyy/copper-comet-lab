import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  let user;
  try { user = await requireAuth(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

  const dbUser = await db.user.findUnique({
    where: { id: user.id },
    select: { referralCode: true },
  });

  const credits = await db.referralCredit.findMany({
    where: { referrerId: user.id },
    include: { referee: { select: { name: true, email: true, tier: true, createdAt: true } } },
    orderBy: { createdAt: "desc" },
  });

  const active = credits.filter((c) => c.referee.tier !== "EXPIRED" && c.referee.tier !== "TRIAL");

  return NextResponse.json({
    code: dbUser?.referralCode ?? "",
    totalReferred: credits.length,
    activeReferred: active.length,
    totalEarned: active.length * 2,
    maxDiscount: 5,
    referrals: credits.map((c) => ({
      name: c.referee.name ?? c.referee.email.split("@")[0],
      active: c.referee.tier !== "EXPIRED" && c.referee.tier !== "TRIAL",
      joinedAt: c.referee.createdAt.toISOString(),
    })),
  });
}
