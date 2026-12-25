import { NextResponse } from "next/server";
import { CHANGELOG } from "@/lib/changelog";

export async function GET() {
  return NextResponse.json(CHANGELOG);
}
