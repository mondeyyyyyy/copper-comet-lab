import { getSession, requireAdmin } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!adminEmails.includes(session.user.email.toLowerCase())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const status = req.nextUrl.searchParams.get("status") ?? "PENDING";

  const payments = await prisma.payment.findMany({
    where: { status: status as "PENDING" | "CONFIRMED" | "REJECTED" | "EXPIRED" },
    include: { user: { select: { id: true, name: true, email: true, tier: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ payments });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
