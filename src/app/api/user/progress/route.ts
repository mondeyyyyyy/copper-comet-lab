import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try {
  const session = await requireAuth();

  const jobs = await db.job.findMany({
    where: { userId: session.id },
    select: { task: true, platform: true, status: true },
  });

  const map = new Map<string, { completed: number; total: number; platform: string }>();

  for (const job of jobs) {
    const key = `${job.task}__${job.platform}`;
    const entry = map.get(key) ?? { completed: 0, total: 0, platform: job.platform };
    entry.total++;
    if (job.status === "COMPLETED") entry.completed++;
    map.set(key, entry);
  }

  const subjects = Array.from(map.entries())
    .map(([key, val]) => ({
      subject: key.split("__")[0],
      platform: val.platform,
      completed: val.completed,
      total: val.total,
    }))
    .sort((a, b) => b.total - a.total);

  return NextResponse.json({ subjects });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
