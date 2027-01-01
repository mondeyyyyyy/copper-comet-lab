import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PLATFORMS } from "@/lib/platforms";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const recentJobs = await prisma.job.findMany({
    where: { createdAt: { gte: oneHourAgo } },
    select: { platform: true, status: true },
  });

  const platformStatus = PLATFORMS.map((p) => {
    const jobs = recentJobs.filter((j: { platform: string }) => j.platform === p.key);
    const completed = jobs.filter((j: { status: string }) => j.status === "COMPLETED").length;
    const failed = jobs.filter((j: { status: string }) => j.status === "FAILED").length;
    const total = jobs.length;

    let status: "operational" | "degraded" | "down" | "unknown" = "unknown";
    if (total === 0) {
      status = "operational";
    } else if (failed === 0) {
      status = "operational";
    } else if (failed / total > 0.5) {
      status = "down";
    } else if (failed > 0) {
      status = "degraded";
    }

    return {
      key: p.key,
      label: p.label,
      status,
      recentJobs: total,
      successRate: total > 0 ? Math.round((completed / total) * 100) : null,
    };
  });

  const overall = platformStatus.some((p) => p.status === "down")
    ? "down"
    : platformStatus.some((p) => p.status === "degraded")
    ? "degraded"
    : "operational";

  return NextResponse.json({ overall, platforms: platformStatus, timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
