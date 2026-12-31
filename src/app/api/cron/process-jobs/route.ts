import { NextResponse } from "next/server";
import { processJobQueue } from "@/lib/job-worker";

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await processJobQueue();

  return NextResponse.json({ ok: true });
}
