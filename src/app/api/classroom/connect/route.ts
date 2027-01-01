import { NextResponse } from "next/server";
import { getSession, requireAuth } from "@/lib/auth";
import { getAuthUrl } from "@/lib/classroom";

export async function GET() {
  try {
    await requireAuth();
  const session = await getSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = getAuthUrl(session.user.id);
  return NextResponse.json({ url });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
