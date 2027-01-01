import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const job = await db.job.findFirst({
    where: { id: params.id, userId: session.user.id },
  });
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  return NextResponse.json(job);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export { PATCH as PUT };

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const job = await db.job.findFirst({
    where: { id: params.id, userId: session.user.id },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const body = await req.json();
  const { action } = body;

  const transitions: Record<string, { from: string[]; to: string }> = {
    cancel: { from: ["QUEUED", "RUNNING", "PAUSED"], to: "CANCELLED" },
    pause: { from: ["RUNNING"], to: "PAUSED" },
    resume: { from: ["PAUSED"], to: "QUEUED" },
    retry: { from: ["FAILED", "CANCELLED"], to: "QUEUED" },
  };

  const transition = transitions[action];
  if (!transition) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  if (!transition.from.includes(job.status)) {
    return NextResponse.json(
      { error: `Cannot ${action} a ${job.status} job` },
      { status: 400 }
    );
  }

  const updated = await db.job.update({
    where: { id: job.id },
    data: { status: transition.to as never },
  });

  await db.activityLog.create({
    data: {
      userId: session.user.id,
      action: `JOB_${action.toUpperCase()}`,
      details: { jobId: job.id, from: job.status, to: transition.to },
    },
  });

  return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
