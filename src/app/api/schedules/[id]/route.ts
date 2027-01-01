import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schedule = await db.schedule.findFirst({
    where: { id: params.id, userId: session.user.id },
  });

  if (!schedule) {
    return NextResponse.json({ error: "Schedule not found" }, { status: 404 });
  }

  const body = await req.json();
  const { enabled, dayOfWeek, timeOfDay } = body;

  const data: Record<string, unknown> = {};
  if (enabled !== undefined) data.enabled = enabled;
  if (dayOfWeek !== undefined) data.dayOfWeek = dayOfWeek;
  if (timeOfDay !== undefined) data.timeOfDay = timeOfDay;

  const updated = await db.schedule.update({
    where: { id: params.id },
    data,
  });

  return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const schedule = await db.schedule.findFirst({
    where: { id: params.id, userId: session.user.id },
  });

  if (!schedule) {
    return NextResponse.json({ error: "Schedule not found" }, { status: 404 });
  }

  await db.schedule.delete({ where: { id: params.id } });
  return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
