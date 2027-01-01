import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { randomBytes } from "crypto";
import { hash } from "bcryptjs";

export async function POST(req: Request) {
  try {
  const { email, token, newPassword } = await req.json();

  if (token && newPassword) {
    const reset = await db.passwordReset.findFirst({
      where: { token, expiresAt: { gt: new Date() }, used: false },
    });
    if (!reset) {
      return NextResponse.json({ error: "Invalid or expired reset link" }, { status: 400 });
    }

    const passwordHash = await hash(newPassword, 12);
    await db.$transaction([
      db.user.update({ where: { id: reset.userId }, data: { passwordHash } }),
      db.passwordReset.update({ where: { id: reset.id }, data: { used: true } }),
    ]);

    return NextResponse.json({ ok: true });
  }

  if (!email) {
    return NextResponse.json({ error: "Email required" }, { status: 400 });
  }

  const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });

  if (!user) {
    return NextResponse.json({ ok: true });
  }

  const recent = await db.passwordReset.count({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 15 * 60 * 1000) } },
  });
  if (recent >= 3) {
    return NextResponse.json({ ok: true });
  }

  const resetToken = randomBytes(32).toString("hex");
  await db.passwordReset.create({
    data: {
      userId: user.id,
      token: resetToken,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  await db.activityLog.create({
    data: {
      userId: user.id,
      action: "PASSWORD_RESET_REQUESTED",
      details: { token: resetToken },
    },
  });

  return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
