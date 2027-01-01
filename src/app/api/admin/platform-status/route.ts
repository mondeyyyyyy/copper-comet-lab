import { getSession, requireAdmin } from "@/lib/auth";
import { NextResponse } from "next/server";
import * as senai from "@/lib/senai";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await requireAdmin();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!adminEmails.includes(session.user.email.toLowerCase())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [slots, jobs, todayJobCount] = await Promise.all([
    senai.getSlots().catch(() => null),
    senai.listJobs().catch(() => null),
    prisma.job.count({
      where: { status: { in: ["RUNNING", "COMPLETED"] }, createdAt: { gte: todayStart } },
    }),
  ]);

  return NextResponse.json({
    apiKeys: senai.getKeyCount(),
    dailyCap: senai.DAILY_API_CAP,
    usedToday: todayJobCount,
    remaining: Math.max(0, senai.DAILY_API_CAP - todayJobCount),
    slots,
    activeJobs: jobs,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
