import { NextResponse } from "next/server";
import { getSession, requireActiveTier } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "50"), 100);

  const where: Record<string, unknown> = { userId: session.user.id };
  if (status) where.status = status;

  const jobs = await db.job.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      account: { select: { platform: true, nickname: true } },
    },
  });

  return NextResponse.json(jobs);
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireActiveTier();
  } catch {
    return NextResponse.json({ error: "Subscription required" }, { status: 403 });
  }

  const body = await req.json();
  const { accountId, task, rush } = body;

  if (!accountId) {
    return NextResponse.json(
      { error: "accountId is required" },
      { status: 400 }
    );
  }

  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId: user.id },
  });

  if (!account) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const job = await db.job.create({
    data: {
      userId: user.id,
      accountId,
      platform: account.platform,
      task: task || "all",
      rush: rush ?? false,
      status: "QUEUED",
    },
  });

  await db.activityLog.create({
    data: {
      userId: user.id,
      action: "JOB_CREATED",
      details: {
        jobId: job.id,
        platform: account.platform,
        task: job.task,
        rush: job.rush,
      },
    },
  });

  return NextResponse.json(job, { status: 201 });
}
