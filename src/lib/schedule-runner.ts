import { prisma } from "./db";
import { publishJobUpdate } from "./events";

export async function processSchedules() {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;

  const dueSchedules = await prisma.schedule.findMany({
    where: {
      enabled: true,
      dayOfWeek,
      user: {
        holidayMode: false,
        examMode: false,
        tier: { in: ["PLUS", "EXAM_PASS"] },
      },
    },
    include: { user: true, account: true },
  });

  for (const schedule of dueSchedules) {
    let targetTime = schedule.timeOfDay;
    if (schedule.randomTime) {
      const [h, m] = targetTime.split(":").map(Number);
      const offset = Math.floor(Math.random() * 60) - 30;
      const totalMins = Math.max(0, Math.min(1439, h * 60 + m + offset));
      targetTime = `${Math.floor(totalMins / 60).toString().padStart(2, "0")}:${(totalMins % 60).toString().padStart(2, "0")}`;
    }

    if (currentTime < targetTime) continue;

    // Skip if already ran today
    if (schedule.lastRunAt) {
      const lastRun = new Date(schedule.lastRunAt);
      if (lastRun.toDateString() === now.toDateString()) continue;
    }

    // Check runs limit
    if (schedule.runsLimit && schedule.runsCompleted >= schedule.runsLimit) continue;

    // Create the job
    const job = await prisma.job.create({
      data: {
        userId: schedule.userId,
        accountId: schedule.accountId,
        platform: schedule.platform,
        task: schedule.task,
        status: "QUEUED",
      },
    });

    await prisma.schedule.update({
      where: { id: schedule.id },
      data: {
        lastRunAt: now,
        runsCompleted: { increment: 1 },
      },
    });

    publishJobUpdate(schedule.userId, job.id, { status: "QUEUED", source: "schedule" });
  }
}
