import { NextResponse } from "next/server";
import { expireUsers } from "@/lib/tier-expiry";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [tierCount, paymentCount] = await Promise.all([
    expireUsers(),
    expirePayments(),
  ]);

  return NextResponse.json({ expiredTiers: tierCount, expiredPayments: paymentCount });
}

async function expirePayments(): Promise<number> {
  const result = await prisma.payment.updateMany({
    where: { status: "PENDING", expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
  return result.count;
}
