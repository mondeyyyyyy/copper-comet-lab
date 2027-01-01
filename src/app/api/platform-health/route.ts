import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PLATFORMS } from "@/lib/platforms";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try { await requireAuth(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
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
