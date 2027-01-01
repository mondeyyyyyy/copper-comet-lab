import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  const now = new Date();

  const announcements = await db.announcement.findMany({
    where: {
      active: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  return NextResponse.json({ announcements });
}

export async function POST(req: NextRequest) {
  await requireAdmin();

  const { title, body, severity, expiresAt } = await req.json();
  if (!title || !body) {
    return NextResponse.json({ error: "title and body required" }, { status: 400 });
  }

  const announcement = await db.announcement.create({
    data: {
      title,
      body,
      severity: severity ?? "info",
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    },
  });

  return NextResponse.json({ announcement }, { status: 201 });
}
