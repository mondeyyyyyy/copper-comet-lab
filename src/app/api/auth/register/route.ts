import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { rateLimitByIp } from "@/lib/rate-limit";
import { sanitize } from "@/lib/sanitize";

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const { ok } = rateLimitByIp(ip, 5, 15 * 60 * 1000);
    if (!ok) {
      return NextResponse.json({ error: "Too many attempts, try again later" }, { status: 429 });
    }

    const body = await req.json();
    const { email, password, name } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existing = await db.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Email already registered" },
        { status: 409 }
      );
    }

    const passwordHash = await hash(password, 12);

    const trialEnds = new Date();
    trialEnds.setDate(trialEnds.getDate() + 7);

    const referralCode = randomBytes(4).toString("hex").toUpperCase();

    const user = await db.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name: name ? sanitize(name).slice(0, 100) : null,
        tier: "TRIAL",
        tierExpiresAt: trialEnds,
        trialUsed: true,
        referralCode,
      },
    });

    return NextResponse.json(
      { id: user.id, email: user.email, trialEndsAt: trialEnds.toISOString() },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
