import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
  const auth = req.headers.get("Authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const discordId = req.nextUrl.searchParams.get("discordId");
  if (!discordId) return NextResponse.json({ error: "Missing discordId" }, { status: 400 });

  const user = await db.user.findUnique({
    where: { discordId },
    select: {
      tier: true,
      yearGroup: true,
      accounts: { select: { platform: true } },
      jobs: {
        where: { createdAt: { gte: new Date(Date.now() - 86400000) } },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { status: true, platform: true },
      },
    },
  });

  if (!user) return NextResponse.json(null);

  const recentFailures = user.jobs.filter((j) => j.status === "FAILED").length;
  const lastJob = user.jobs[0] ?? null;

  return NextResponse.json({
    tier: user.tier,
    platforms: user.accounts.map((a) => a.platform),
    recentFailures,
    lastJobStatus: lastJob?.status ?? null,
    lastJobPlatform: lastJob?.platform ?? null,
    yearGroup: user.yearGroup,
  });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
