import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { randomBytes } from "crypto";

const qrTokens = new Map<string, { userId: string; expiresAt: number }>();

export async function POST(req: NextRequest) {
  try {
  const { action, token } = await req.json();

  if (action === "generate") {
    const session = await getSession();
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const qrToken = randomBytes(32).toString("hex");
    qrTokens.set(qrToken, {
      userId: session.user.id,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    setTimeout(() => qrTokens.delete(qrToken), 5 * 60 * 1000);

    return NextResponse.json({ token: qrToken, expiresIn: 300 });
  }

  if (action === "scan") {
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });

    const entry = qrTokens.get(token);
    if (!entry) return NextResponse.json({ error: "Invalid or expired QR code" }, { status: 400 });
    if (entry.expiresAt < Date.now()) {
      qrTokens.delete(token);
      return NextResponse.json({ error: "QR code expired" }, { status: 400 });
    }

    qrTokens.delete(token);

    const user = await prisma.user.findUnique({
      where: { id: entry.userId },
      select: { id: true, email: true, tier: true },
    });

    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    return NextResponse.json({
      userId: user.id,
      email: user.email,
      tier: user.tier,
      authenticated: true,
    });
  }

  if (action === "poll") {
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });
    const entry = qrTokens.get(token);
    if (!entry) return NextResponse.json({ status: "expired" });
    if (entry.expiresAt < Date.now()) {
      qrTokens.delete(token);
      return NextResponse.json({ status: "expired" });
    }
    return NextResponse.json({ status: "pending" });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
