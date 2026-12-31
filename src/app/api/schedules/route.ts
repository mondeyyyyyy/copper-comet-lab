import { NextResponse } from "next/server";
import { getSession, requireActiveTier } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schedules = await db.schedule.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json(schedules);
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireActiveTier();
  } catch {
    return NextResponse.json({ error: "Subscription required" }, { status: 403 });
  }

  if (user.tier !== "PLUS" && user.tier !== "TRIAL") {
    return NextResponse.json(
      { error: "Schedules require Plus tier" },
      { status: 403 }
    );
  }

  const body = await req.json();
  const { accountId, platform, dayOfWeek, timeOfDay } = body;

  if (!accountId || !platform || dayOfWeek === undefined || !timeOfDay) {
    return NextResponse.json(
      { error: "accountId, platform, dayOfWeek, and timeOfDay are required" },
      { status: 400 }
    );
  }

  const existing = await db.schedule.findUnique({
    where: {
      userId_platform: { userId: user.id, platform },
    },
  });

  if (existing) {
    return NextResponse.json(
      { error: "You already have a schedule for this platform" },
      { status: 409 }
    );
  }

  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId: user.id, platform },
  });

  if (!account) {
    return NextResponse.json(
      { error: "No matching account found" },
      { status: 404 }
    );
  }

  const schedule = await db.schedule.create({
    data: {
      userId: user.id,
      accountId,
      platform,
      dayOfWeek,
      timeOfDay,
      task: "all",
      enabled: true,
    },
  });

  return NextResponse.json(schedule, { status: 201 });
}
