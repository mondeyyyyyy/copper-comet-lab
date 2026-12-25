import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const { ok } = rateLimit(`waitlist:${ip}`, 3, 3600000);
  if (!ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const { email } = await req.json();
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email required" }, { status: 400 });
  }

  const existing = await prisma.waitlistEntry.findUnique({ where: { email: email.toLowerCase() } });
  if (existing) return NextResponse.json({ ok: true, message: "Already on the waitlist" });

  await prisma.waitlistEntry.create({ data: { email: email.toLowerCase() } });
  return NextResponse.json({ ok: true, message: "Added to waitlist" }, { status: 201 });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const adminKey = searchParams.get("key");
  if (adminKey !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const entries = await prisma.waitlistEntry.findMany({
    where: { admittedAt: null },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ count: entries.length, entries });
}
