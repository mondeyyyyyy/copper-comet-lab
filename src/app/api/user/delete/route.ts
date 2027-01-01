import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function DELETE(req: Request) {
  let user;
  try { user = await requireAuth(req); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

  const { password } = await req.json();
  if (!password) return NextResponse.json({ error: "Password required to confirm" }, { status: 400 });

  const dbUser = await db.user.findUnique({ where: { id: user.id } });
  if (!dbUser) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { compare } = await import("bcryptjs");
  const valid = await compare(password, dbUser.passwordHash);
  if (!valid) return NextResponse.json({ error: "Wrong password" }, { status: 401 });

  await db.user.delete({ where: { id: user.id } });

  return NextResponse.json({ ok: true, message: "Account deleted" });
}
