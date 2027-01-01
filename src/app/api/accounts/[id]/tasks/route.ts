import { NextRequest, NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getTasksForPlatform } from "@/lib/platform-tasks";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const account = await prisma.connectedAccount.findFirst({
    where: { id, userId: session.user.id },
    select: { platform: true },
  });

  if (!account) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  const tasks = getTasksForPlatform(account.platform);
  return NextResponse.json({ platform: account.platform, tasks });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
