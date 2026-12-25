import { NextResponse } from "next/server";
import { expireUsers } from "@/lib/tier-expiry";

export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const count = await expireUsers();

  return NextResponse.json({ expired: count });
}
