import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { generateWeeklyReport } from "@/lib/weekly-report";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const report = await generateWeeklyReport(session.user.id);
  return NextResponse.json(report);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
