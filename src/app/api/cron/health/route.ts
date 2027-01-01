import { NextRequest, NextResponse } from "next/server";
import { checkAllAccountsHealth } from "@/lib/account-health";
import { verifyCronSecret } from "@/lib/cron-auth";

export async function POST(req: NextRequest) {
  const denied = verifyCronSecret(req);
  if (denied) return denied;

  const results = await checkAllAccountsHealth();
  const healthy = results.filter((r) => r.healthy).length;
  const unhealthy = results.filter((r) => !r.healthy).length;

  return NextResponse.json({ total: results.length, healthy, unhealthy, results });
}
