import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { rateLimitByUser } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
  const session = await requireAuth();
  const { ok: rl } = rateLimitByUser(session.id, "fingerprint", 5, 60000);
  if (!rl) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const body = await req.json();
  const fp = body.fingerprint as string | undefined;
  if (!fp || typeof fp !== "string" || fp.length > 128) {
    return NextResponse.json({ error: "Invalid fingerprint" }, { status: 400 });
  }

  const user = await db.user.findUnique({
    where: { id: session.id },
    select: { deviceFingerprint: true },
  });

  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const existing = (user.deviceFingerprint ?? "").split(",").filter(Boolean);
  if (existing.includes(fp)) {
    return NextResponse.json({ ok: true, devices: existing.length });
  }

  if (existing.length >= 3) {
    return NextResponse.json({ error: "Too many devices. Max 3." }, { status: 403 });
  }

  const updated = [...existing, fp].join(",");
  await db.user.update({
    where: { id: session.id },
    data: { deviceFingerprint: updated },
  });

  return NextResponse.json({ ok: true, devices: existing.length + 1 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
