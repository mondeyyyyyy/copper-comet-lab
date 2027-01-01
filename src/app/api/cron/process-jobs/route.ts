import { NextResponse } from "next/server";
import { processJobQueue } from "@/lib/job-worker";
import { verifyCronSecret } from "@/lib/cron-auth";



export async function POST(req: Request) {
  try {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  await processJobQueue();

  return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
