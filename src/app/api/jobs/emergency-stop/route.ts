import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function POST() {
  const session = await requireAuth();

  const result = await db.job.updateMany({
    where: {
      userId: session.id,
      status: { in: ["PENDING", "RUNNING"] },
    },
    data: { status: "CANCELLED" },
  });

  return NextResponse.json({ stopped: result.count });
}
