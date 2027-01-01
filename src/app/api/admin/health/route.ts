import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import * as senai from "@/lib/senai";

export async function GET() {
  try { await requireAdmin(); } catch { return NextResponse.json({ error: "Forbidden" }, { status: 403 }); }

  const checks: Record<string, { status: string; detail?: string }> = {};

  try {
    await db.$queryRawUnsafe("SELECT 1");
    checks.database = { status: "ok" };
  } catch (e) {
    checks.database = { status: "down", detail: e instanceof Error ? e.message : "unknown" };
  }

  try {
    const slots = await senai.getSlots() as Record<string, unknown>;
    checks.platform_api = { status: "ok", detail: `${senai.getKeyCount()} keys, slots: ${JSON.stringify(slots).slice(0, 100)}` };
  } catch (e) {
    checks.platform_api = { status: "down", detail: e instanceof Error ? e.message : "unknown" };
  }

  const [userCount, jobsToday, pendingPayments, activeSchedules] = await Promise.all([
    db.user.count().catch(() => -1),
    db.job.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }).catch(() => -1),
    db.payment.count({ where: { status: "PENDING" } }).catch(() => -1),
    db.schedule.count({ where: { enabled: true } }).catch(() => -1),
  ]);

  const allUp = Object.values(checks).every((c) => c.status === "ok");

  return NextResponse.json({
    status: allUp ? "healthy" : "degraded",
    checks,
    stats: { userCount, jobsToday, pendingPayments, activeSchedules },
  });
}
