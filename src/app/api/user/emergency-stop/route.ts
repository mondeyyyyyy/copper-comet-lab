import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST() {
  let user;
  try { user = await requireAuth(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

  const [cancelledJobs, disabledSchedules] = await db.$transaction([
    db.job.updateMany({
      where: { userId: user.id, status: { in: ["QUEUED", "RUNNING"] } },
      data: { status: "CANCELLED" },
    }),
    db.schedule.updateMany({
      where: { userId: user.id, enabled: true },
      data: { enabled: false },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    cancelledJobs: cancelledJobs.count,
    disabledSchedules: disabledSchedules.count,
    message: `stopped ${cancelledJobs.count} jobs and paused ${disabledSchedules.count} schedules`,
  });
}
