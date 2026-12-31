import { prisma } from "./db";
import { publishJobUpdate } from "./events";

const BACKOFF_DELAYS = [30_000, 120_000, 300_000]; // 30s, 2m, 5m

export async function scheduleRetry(jobId: string): Promise<boolean> {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.retryCount >= job.maxRetries) return false;

  const delay = BACKOFF_DELAYS[Math.min(job.retryCount, BACKOFF_DELAYS.length - 1)];
  const nextRetryAt = new Date(Date.now() + delay);

  await prisma.job.update({
    where: { id: jobId },
    data: {
      status: "QUEUED",
      retryCount: job.retryCount + 1,
      nextRetryAt,
      error: null,
    },
  });

  publishJobUpdate(job.userId, jobId, {
    status: "QUEUED",
    message: `Retry ${job.retryCount + 1}/${job.maxRetries} in ${delay / 1000}s`,
  });

  return true;
}

export async function getRetryableJobs() {
  return prisma.job.findMany({
    where: {
      status: "QUEUED",
      nextRetryAt: { lte: new Date() },
      retryCount: { gt: 0 },
    },
    orderBy: { nextRetryAt: "asc" },
    take: 10,
  });
}
