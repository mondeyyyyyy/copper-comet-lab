import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  try { await requireAuth(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  const data = req.nextUrl.searchParams.get("data");
  if (!data) return NextResponse.json({ error: "missing data" }, { status: 400 });

  const svg = await QRCode.toString(data, { type: "svg", margin: 2, width: 200 });
  return new NextResponse(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" } });
}
