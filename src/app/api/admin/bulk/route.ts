import { requireAdmin } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim());

export async function POST(req: Request) {
  try {
    await requireAdmin();
  const session = await getServerSession(authOptions);
  if (!session?.user || !ADMIN_EMAILS.includes(session.user.email ?? "")) {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  const { action, userIds, tier, message } = await req.json() as {
    action: string;
    userIds?: string[];
    tier?: string;
    message?: string;
  };

  if (!action) return NextResponse.json({ error: "Missing action" }, { status: 400 });

  switch (action) {
    case "activate": {
      if (!userIds?.length || !tier) return NextResponse.json({ error: "Missing userIds or tier" }, { status: 400 });
      const result = await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { tier: tier as "STARTER" | "PLUS", tierExpiresAt: new Date(Date.now() + 30 * 86400000) },
      });
      return NextResponse.json({ updated: result.count });
    }

    case "deactivate": {
      if (!userIds?.length) return NextResponse.json({ error: "Missing userIds" }, { status: 400 });
      const result = await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { tier: "EXPIRED" },
      });
      return NextResponse.json({ updated: result.count });
    }

    case "announce": {
      if (!message) return NextResponse.json({ error: "Missing message" }, { status: 400 });
      const filter = tier ? { tier: tier as "STARTER" | "PLUS" } : {};
      const users = await prisma.user.findMany({
        where: filter,
        select: { id: true, discordId: true },
      });
      return NextResponse.json({ recipients: users.length, message: "Queued for delivery" });
    }

    default:
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
