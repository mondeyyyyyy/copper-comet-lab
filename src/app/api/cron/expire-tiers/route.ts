import { NextResponse } from "next/server";
import { expireUsers } from "@/lib/tier-expiry";
import { prisma } from "@/lib/db";
import { verifyCronSecret } from "@/lib/cron-auth";



export async function POST(req: Request) {
  try {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  const [tierCount, paymentCount] = await Promise.all([
    expireUsers(),
    expirePayments(),
  ]);

  return NextResponse.json({ expiredTiers: tierCount, expiredPayments: paymentCount });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

async function expirePayments(): Promise<number> {
  const result = await prisma.payment.updateMany({
    where: { status: "PENDING", expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
  return result.count;
}
