import { requireAuth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { requireActiveTier } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST() {
  let user;
  try {
    await requireAuth();
    user = await requireActiveTier();
  } catch {
    return NextResponse.json({ error: "Subscription required" }, { status: 403 });
  }

  const accounts = await db.connectedAccount.findMany({
    where: { userId: user.id },
  });

  if (accounts.length === 0) {
    return NextResponse.json(
      { error: "No connected accounts" },
      { status: 400 }
    );
  }

  const jobs = await db.job.createManyAndReturn({
    data: accounts.map((acc) => ({
      userId: user.id,
      accountId: acc.id,
      platform: acc.platform,
      task: "all",
      status: "QUEUED" as const,
    })),
  });

  await db.activityLog.create({
    data: {
      userId: user.id,
      action: "RUN_ALL",
      details: { jobCount: jobs.length },
    },
  });

  return NextResponse.json({ created: jobs.length, jobs }, { status: 201 });
}
