import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditLog } from "@/lib/audit";
import { notifyPaymentConfirmed } from "@/lib/email";
import { rateLimitByUser } from "@/lib/rate-limit";
import { notifyPaymentAction, notifyRoleSync } from "@/lib/discord-webhook";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!adminEmails.includes(session.user.email.toLowerCase())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { ok: rl } = rateLimitByUser(session.user.id, "payment-confirm", 10, 60000);
  if (!rl) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const { id } = await params;
  const body = await req.json();
  const { action, reason } = body;

  const payment = await prisma.payment.findUnique({ where: { id }, include: { user: true } });
  if (!payment) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  if (payment.status !== "PENDING") {
    return NextResponse.json({ error: `Payment already ${payment.status.toLowerCase()}` }, { status: 400 });
  }

  if (action === "confirm") {
    const tierExpiresAt = new Date(Date.now() + payment.duration * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.payment.update({
        where: { id },
        data: { status: "CONFIRMED", confirmedBy: session.user.email, confirmedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: payment.userId },
        data: { tier: payment.tier, tierExpiresAt },
      }),
    ]);

    await auditLog(session.user.id, "PAYMENT_CONFIRMED", payment.userId, {
      paymentId: id, tier: payment.tier, amount: payment.amount, reference: payment.reference,
    });

    notifyPaymentConfirmed(payment.userId, payment.tier).catch(() => {});
    notifyPaymentAction("confirmed", { name: payment.user.name, email: payment.user.email }, { reference: payment.reference, tier: payment.tier, amount: payment.amount }).catch(() => {});

    if (payment.user.discordId) {
      notifyRoleSync(payment.user.discordId, payment.tier).catch(() => {});
    }

    return NextResponse.json({ success: true, message: `${payment.user.name ?? payment.user.email} activated on ${payment.tier} until ${tierExpiresAt.toISOString().slice(0, 10)}` });
  }

  if (action === "reject") {
    await prisma.payment.update({
      where: { id },
      data: { status: "REJECTED", rejectedReason: reason ?? "Payment not received" },
    });

    await auditLog(session.user.id, "PAYMENT_REJECTED", payment.userId, {
      paymentId: id, reason: reason ?? "Payment not received", reference: payment.reference,
    });

    notifyPaymentAction("rejected", { name: payment.user.name, email: payment.user.email }, { reference: payment.reference, tier: payment.tier, amount: payment.amount }).catch(() => {});

    return NextResponse.json({ success: true, message: "Payment rejected" });
  }

  return NextResponse.json({ error: "Invalid action. Use confirm or reject" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
