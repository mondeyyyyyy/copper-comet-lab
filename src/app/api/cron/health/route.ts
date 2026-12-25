import { NextRequest, NextResponse } from "next/server";
import { checkAllAccountsHealth } from "@/lib/account-health";

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const results = await checkAllAccountsHealth();
  const healthy = results.filter((r) => r.healthy).length;
  const unhealthy = results.filter((r) => !r.healthy).length;

  return NextResponse.json({ total: results.length, healthy, unhealthy, results });
}
