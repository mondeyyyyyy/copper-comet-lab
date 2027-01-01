import { NextRequest, NextResponse } from "next/server";
import { processJobQueue } from "@/lib/job-worker";
import { processSchedules } from "@/lib/schedule-runner";
import { verifyCronSecret } from "@/lib/cron-auth";



export async function POST(req: NextRequest) {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  try {
    await processSchedules();
    await processJobQueue();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
