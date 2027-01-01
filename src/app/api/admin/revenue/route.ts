import { requireAdmin } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAdmin();
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [activeUsers, totalUsers, confirmedPayments, pendingPayments, tierBreakdown, recentRevenue] = await Promise.all([
    prisma.user.count({ where: { tier: { notIn: ["EXPIRED", "TRIAL"] } } }),
    prisma.user.count(),
    prisma.payment.aggregate({
      where: { status: "CONFIRMED", createdAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) } },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.payment.count({ where: { status: "PENDING" } }),
    prisma.user.groupBy({ by: ["tier"], _count: true }),
    prisma.adminRevenue.findMany({ orderBy: { month: "desc" }, take: 12 }),
  ]);

  const mrr = confirmedPayments._sum.amount ?? 0;
  const starterCount = tierBreakdown.find((t) => t.tier === "STARTER")?._count ?? 0;
  const plusCount = tierBreakdown.find((t) => t.tier === "PLUS")?._count ?? 0;
  const trialCount = tierBreakdown.find((t) => t.tier === "TRIAL")?._count ?? 0;
  const expiredCount = tierBreakdown.find((t) => t.tier === "EXPIRED")?._count ?? 0;

  await prisma.adminRevenue.upsert({
    where: { month: thisMonth },
    update: { mrr, newUsers: trialCount },
    create: { month: thisMonth, mrr, newUsers: trialCount },
  });

  return NextResponse.json({
    thisMonth,
    mrr,
    activeUsers,
    totalUsers,
    pendingPayments,
    confirmedThisMonth: confirmedPayments._count,
    tiers: { STARTER: starterCount, PLUS: plusCount, TRIAL: trialCount, EXPIRED: expiredCount },
    history: recentRevenue,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
