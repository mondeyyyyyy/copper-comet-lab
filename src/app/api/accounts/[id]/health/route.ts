import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkAccountHealth } from "@/lib/account-health";
import { rateLimitByUser } from "@/lib/rate-limit";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { ok } = rateLimitByUser(session.user.id, "health-check", 5, 300000);
  if (!ok) return NextResponse.json({ error: "Too many health checks, try again in 5 minutes" }, { status: 429 });

  const { id } = await params;
  const account = await prisma.connectedAccount.findFirst({
    where: { id, userId: session.user.id },
  });

  if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  const result = await checkAccountHealth(id);
  return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
