import { prisma } from "./db";
import { getResolvedSettings, PlatformSettingsData } from "./settings";
import { publishJobUpdate, publishAdminAlert } from "./events";
import { notifyJobComplete } from "./email";
import * as senai from "./senai";

const PROXY_LIST = (process.env.PROXY_LIST ?? "").split(",").filter(Boolean);
const MAX_CONCURRENT = parseInt(process.env.MAX_CONCURRENT_JOBS ?? "3", 10);
let running = 0;

function getRandomProxy(): string | undefined {
  if (PROXY_LIST.length === 0) return undefined;
  return PROXY_LIST[Math.floor(Math.random() * PROXY_LIST.length)];
}

function isWithinSubmissionWindow(settings: PlatformSettingsData): boolean {
  if (!settings.timing?.submissionWindow) return true;
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const current = `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  return current >= settings.timing.submissionWindow.start && current <= settings.timing.submissionWindow.end;
}

async function checkCapacity() {
  const [totalJobs, jobsByPlatform, totalSchedules] = await Promise.all([
    prisma.job.count({ where: { status: { in: ["QUEUED", "RUNNING"] } } }),
    prisma.job.groupBy({ by: ["platform"], where: { status: { in: ["QUEUED", "RUNNING"] } }, _count: true }),
    prisma.schedule.count({ where: { enabled: true } }),
  ]);

  const JOB_WARN = 40;
  const JOB_CRITICAL = 47;
  const SCHEDULE_WARN = 40;
  const SCHEDULE_CRITICAL = 45;

  if (totalJobs >= JOB_CRITICAL) {
    publishAdminAlert({
      type: "capacity:jobs",
      message: `Critical: ${totalJobs}/50 daily job slots used`,
      severity: "critical",
      data: { current: totalJobs, limit: 50 },
    });
  } else if (totalJobs >= JOB_WARN) {
    publishAdminAlert({
      type: "capacity:jobs",
      message: `Warning: ${totalJobs}/50 daily job slots used`,
      severity: "warn",
      data: { current: totalJobs, limit: 50 },
    });
  }

  if (totalSchedules >= SCHEDULE_CRITICAL) {
    publishAdminAlert({
      type: "capacity:schedules",
      message: `Critical: ${totalSchedules}/46 schedule slots used`,
      severity: "critical",
      data: { current: totalSchedules, limit: 46 },
    });
  } else if (totalSchedules >= SCHEDULE_WARN) {
    publishAdminAlert({
      type: "capacity:schedules",
      message: `Warning: ${totalSchedules}/46 schedule slots used`,
      severity: "warn",
      data: { current: totalSchedules, limit: 46 },
    });
  }

  for (const group of jobsByPlatform) {
    if (group._count >= 20) {
      publishAdminAlert({
        type: "capacity:platform",
        message: `Warning: ${group.platform} at ${group._count}/23 platform slots`,
        severity: group._count >= 22 ? "critical" : "warn",
        data: { platform: group.platform, current: group._count, limit: 23 },
      });
    }
  }
}

async function executeJob(jobId: string) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { account: true, user: true },
  });

  if (!job || job.status !== "QUEUED") return;

  const settings = await getResolvedSettings(job.userId, job.platform, job.accountId);

  if (settings.antiDetection?.conflictDetection) {
    const recentFingerprints = await prisma.sessionFingerprint.findMany({
      where: { userId: job.userId, lastSeenAt: { gte: new Date(Date.now() - 5 * 60 * 1000) } },
    });
    if (recentFingerprints.length > 0) {
      publishJobUpdate(job.userId, jobId, { status: "QUEUED", message: "User recently active — delaying to avoid conflict" });
      return;
    }
  }

  if (!isWithinSubmissionWindow(settings)) {
    publishJobUpdate(job.userId, jobId, { status: "QUEUED", message: "Waiting for submission window" });
    return;
  }

  running++;
  const proxyIp = settings.proxy?.enabled ? getRandomProxy() : undefined;

  try {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: "RUNNING", startedAt: new Date(), proxyIp },
    });

    publishJobUpdate(job.userId, jobId, { status: "RUNNING", progress: 0 });

    // Apply user's settings to the platform account before running
    if (settings.accuracy || settings.timing) {
      const senaiSettings: Record<string, unknown> = {};
      if (settings.accuracy?.min !== undefined) senaiSettings.accuracy_min = settings.accuracy.min;
      if (settings.accuracy?.max !== undefined) senaiSettings.accuracy_max = settings.accuracy.max;
      if (settings.timing?.minDelay !== undefined) senaiSettings.min_delay = settings.timing.minDelay;
      if (settings.timing?.maxDelay !== undefined) senaiSettings.max_delay = settings.timing.maxDelay;
      await senai.updateSettings(senaiSettings, { accountId: job.accountId }).catch(() => {});
    }

    publishJobUpdate(job.userId, jobId, { status: "RUNNING", progress: 5, message: "Signing in..." });

    // Sign in via platform API
    const signInResult = await senai.signIn(job.accountId) as Record<string, unknown>;
    const signInId = (signInResult.sign_in_id ?? signInResult.id) as string | undefined;

    if (!signInId) {
      throw new Error("Platform sign-in failed: no sign_in_id returned");
    }

    publishJobUpdate(job.userId, jobId, { status: "RUNNING", progress: 20, message: "Signed in, loading tasks..." });

    // Determine which tasks to run
    const availableTasks = (signInResult.tasks ?? []) as Array<{ id: string; name: string; status?: string }>;
    let taskIds: string[] = [];

    if (job.task === "all") {
      taskIds = availableTasks
        .filter((t) => t.status !== "completed")
        .slice(0, 5)
        .map((t) => t.id);
    } else {
      taskIds = [job.task];
    }

    if (taskIds.length === 0) {
      publishJobUpdate(job.userId, jobId, { status: "COMPLETED", progress: 100, message: "No tasks to complete" });
      await prisma.job.update({
        where: { id: jobId },
        data: { status: "COMPLETED", completedAt: new Date(), progress: 100, hoursSaved: 0 },
      });
      return;
    }

    publishJobUpdate(job.userId, jobId, { status: "RUNNING", progress: 30, message: `Starting ${taskIds.length} task(s)...` });

    // Start tasks via platform API (no Discord DMs — we handle notifications ourselves)
    const startResult = await senai.startTasks(signInId, taskIds, false) as Record<string, unknown>;
    const senaiJobId = startResult.id as string | undefined;

    if (senaiJobId) {
      await prisma.job.update({ where: { id: jobId }, data: { senaiJobId } });
    }

    // Poll for completion
    let progress = 30;
    let completed = false;
    let pollAttempts = 0;
    const maxPollAttempts = 120; // 10 minutes at 5s intervals

    while (!completed && pollAttempts < maxPollAttempts) {
      await new Promise((r) => setTimeout(r, 5000));
      pollAttempts++;

      if (senaiJobId) {
        const jobStatus = await senai.getJob(senaiJobId) as Record<string, unknown>;
        const newProgress = (jobStatus.progress as number) ?? progress;
        const status = jobStatus.status as string;

        if (newProgress > progress) {
          progress = newProgress;
          publishJobUpdate(job.userId, jobId, { status: "RUNNING", progress, message: `Working... ${progress}%` });
          await prisma.job.update({ where: { id: jobId }, data: { progress } });
        }

        if (status === "completed" || status === "done") {
          completed = true;
        } else if (status === "failed" || status === "error") {
          throw new Error(`Platform job failed: ${jobStatus.error ?? "unknown error"}`);
        }
      } else {
        // No job ID returned — check via list_jobs
        const allJobs = await senai.listJobs() as { jobs?: Array<Record<string, unknown>> };
        const latest = allJobs.jobs?.[0];
        if (latest?.status === "completed" || latest?.status === "done") {
          completed = true;
          progress = 100;
        }
        pollAttempts += 4; // listJobs is heavier, skip ahead
      }
    }

    if (!completed) {
      throw new Error("Job timed out after 10 minutes");
    }

    const result = { completed: true, tasksRun: taskIds.length, hoursSaved: taskIds.length * 0.3 } as Record<string, unknown>;

    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        progress: 100,
        result: result as object,
        hoursSaved: (result.hoursSaved as number) ?? 0.5,
      },
    });

    publishJobUpdate(job.userId, jobId, { status: "COMPLETED", progress: 100, result });
    notifyJobComplete(job.userId, job.platform, "completed").catch(() => {});

    await prisma.activityLog.create({
      data: {
        userId: job.userId,
        action: "job:completed",
        details: { jobId, platform: job.platform, hoursSaved: (result.hoursSaved as number) ?? 0.5 },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const retryCount = (job.result as Record<string, unknown>)?.retryCount as number ?? 0;
    const maxRetries = settings.antiDetection?.smartRetries !== false ? 1 : 0;

    if (retryCount < maxRetries) {
      const newProxy = getRandomProxy();
      await prisma.job.update({
        where: { id: jobId },
        data: {
          status: "QUEUED",
          proxyIp: newProxy,
          result: { retryCount: retryCount + 1, lastError: message } as object,
        },
      });
      publishJobUpdate(job.userId, jobId, {
        status: "QUEUED",
        message: `Retrying with different proxy (attempt ${retryCount + 2})`,
      });
      await prisma.activityLog.create({
        data: {
          userId: job.userId,
          action: "job:retry",
          details: { jobId, platform: job.platform, attempt: retryCount + 2, error: message },
        },
      });
    } else {
      await prisma.job.update({
        where: { id: jobId },
        data: { status: "FAILED", result: { error: message, retryCount } as object },
      });
      publishJobUpdate(job.userId, jobId, { status: "FAILED", error: message });
      notifyJobComplete(job.userId, job.platform, "failed").catch(() => {});
      await prisma.activityLog.create({
        data: {
          userId: job.userId,
          action: "job:failed",
          details: { jobId, platform: job.platform, error: message, retryCount },
        },
      });
    }
  } finally {
    running--;
  }
}

export async function processJobQueue() {
  if (running >= MAX_CONCURRENT) return;

  await checkCapacity();

  const jobs = await prisma.job.findMany({
    where: { status: "QUEUED" },
    orderBy: [{ rush: "desc" }, { priority: "desc" }, { createdAt: "asc" }],
    take: MAX_CONCURRENT - running,
  });

  for (const job of jobs) {
    // Check if user is on holiday mode
    const user = await prisma.user.findUnique({ where: { id: job.userId } });
    if (user?.holidayMode || user?.examMode) {
      const reason = user.examMode ? "Exam mode active" : "Holiday mode active";
      await prisma.job.update({
        where: { id: job.id },
        data: { status: "CANCELLED", result: { reason } as object },
      });
      publishJobUpdate(job.userId, job.id, { status: "CANCELLED", reason });
      continue;
    }

    executeJob(job.id).catch(console.error);
  }
}
