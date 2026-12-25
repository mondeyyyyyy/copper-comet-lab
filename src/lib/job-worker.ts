import { prisma } from "./db";
import { decrypt } from "./crypto";
import { getResolvedSettings, PlatformSettingsData } from "./settings";
import { publishJobUpdate, publishAdminAlert } from "./events";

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
    // TODO: Check if student is currently logged in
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

    const username = decrypt(job.account.encryptedUsername, job.userId);
    const password = decrypt(job.account.encryptedPassword, job.userId);

    // SenAI MCP bridge call
    const bridgeUrl = process.env.SENAI_BRIDGE_URL ?? "http://localhost:3001";
    const response = await fetch(`${bridgeUrl}/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: job.platform,
        username,
        password,
        task: job.task,
        settings,
        proxy: proxyIp,
      }),
    });

    if (!response.ok) {
      throw new Error(`Bridge returned ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (reader) {
      const decoder = new TextDecoder();
      let done = false;
      while (!done) {
        const { value, done: streamDone } = await reader.read();
        done = streamDone;
        if (value) {
          const text = decoder.decode(value, { stream: true });
          const lines = text.split("\n").filter(Boolean);
          for (const line of lines) {
            try {
              const update = JSON.parse(line);
              publishJobUpdate(job.userId, jobId, update);

              if (update.answer) {
                await prisma.answerMemory.upsert({
                  where: {
                    userId_platform_questionHash: {
                      userId: job.userId,
                      platform: job.platform,
                      questionHash: update.questionHash,
                    },
                  },
                  update: { answer: update.answer, questionText: update.questionText ?? "" },
                  create: {
                    userId: job.userId,
                    platform: job.platform,
                    questionHash: update.questionHash,
                    questionText: update.questionText ?? "",
                    answer: update.answer,
                  },
                });
              }
            } catch {
              /* ignore malformed stream lines */
            }
          }
        }
      }
    }

    const result = await response.json().catch(() => ({}));

    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        result: result as object,
        hoursSaved: result.hoursSaved ?? 0.5,
      },
    });

    publishJobUpdate(job.userId, jobId, { status: "COMPLETED", result });

    await prisma.activityLog.create({
      data: {
        userId: job.userId,
        action: "job:completed",
        details: { jobId, platform: job.platform, hoursSaved: result.hoursSaved ?? 0.5 },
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
