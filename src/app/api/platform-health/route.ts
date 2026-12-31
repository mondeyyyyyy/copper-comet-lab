import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PLATFORMS } from "@/lib/platforms";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await prisma.platformHealth.findMany({
    orderBy: { platform: "asc" },
  });

  const platformList = Object.entries(PLATFORMS).map(([key, val]) => {
    const h = health.find((p) => p.platform === key);
    return {
      id: key,
      name: val.label,
      status: h?.status ?? "UNKNOWN",
      latency: h?.latency ?? null,
      errorRate: h?.errorRate ?? 0,
      lastCheck: h?.lastCheck ?? null,
    };
  });

  return NextResponse.json({ platforms: platformList });
}
