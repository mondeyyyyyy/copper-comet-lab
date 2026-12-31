import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createAccessCode, createBulkCodes } from "@/lib/codes";
import { db } from "@/lib/db";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const codes = await db.accessCode.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json(codes);
}

export async function POST(req: Request) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const { tier, durationDays, count, type, maxUses } = body;

  if (!tier || !durationDays) {
    return NextResponse.json(
      { error: "tier and durationDays are required" },
      { status: 400 }
    );
  }

  if (!["STARTER", "PLUS"].includes(tier)) {
    return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
  }

  if (count && count > 1) {
    const codes = await createBulkCodes({
      tier,
      durationDays,
      count: Math.min(count, 50),
      createdBy: admin.id,
    });
    return NextResponse.json({ codes }, { status: 201 });
  }

  const code = await createAccessCode({
    tier,
    durationDays,
    type,
    maxUses,
    createdBy: admin.id,
  });

  return NextResponse.json(code, { status: 201 });
}
