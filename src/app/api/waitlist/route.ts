import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  try {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const { ok } = rateLimit(`waitlist:${ip}`, 3, 3600000);
  if (!ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const { email, discordTag, source } = await req.json();
  if ((!email || typeof email !== "string" || !email.includes("@")) && !discordTag) {
    return NextResponse.json({ error: "need an email or discord tag" }, { status: 400 });
  }

  const existing = email
    ? await prisma.waitlistEntry.findUnique({ where: { email: email.toLowerCase() } })
    : null;
  if (existing) return NextResponse.json({ ok: true, message: "already on the list" });

  await prisma.waitlistEntry.create({
    data: {
      email: email?.toLowerCase() ?? null,
      discordTag: discordTag ?? null,
      source: source ?? "website",
    },
  });
  return NextResponse.json({ ok: true, message: "Added to waitlist" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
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
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
