import { NextResponse } from "next/server";
import { CHANGELOG } from "@/lib/changelog";

export async function GET() {
  try {
  return NextResponse.json(CHANGELOG);
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
