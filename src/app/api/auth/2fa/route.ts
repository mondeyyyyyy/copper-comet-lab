import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateSecret, verifyTOTP, getOtpAuthUrl } from "@/lib/totp";

export async function POST(req: NextRequest) {
  try {
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { action, token } = await req.json();

  if (action === "setup") {
    const secret = generateSecret();
    await prisma.user.update({ where: { id: session.user.id }, data: { twoFactorSecret: secret } });
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    const otpUrl = getOtpAuthUrl(secret, user!.email);
    return NextResponse.json({ secret, otpUrl });
  }

  if (action === "enable") {
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (!user?.twoFactorSecret) return NextResponse.json({ error: "Setup 2FA first" }, { status: 400 });

    if (!verifyTOTP(user.twoFactorSecret, token)) {
      return NextResponse.json({ error: "Invalid token" }, { status: 400 });
    }

    await prisma.user.update({ where: { id: session.user.id }, data: { twoFactorEnabled: true } });
    return NextResponse.json({ enabled: true });
  }

  if (action === "disable") {
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });
    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    if (!user?.twoFactorSecret) return NextResponse.json({ error: "2FA not set up" }, { status: 400 });

    if (!verifyTOTP(user.twoFactorSecret, token)) {
      return NextResponse.json({ error: "Invalid token" }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    return NextResponse.json({ enabled: false });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
