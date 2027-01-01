import { NextResponse } from "next/server";
import { searchByTopic, getTopicFrequency, getPredictions } from "@/lib/topic-search";
import { requireActiveTier, requireAuth } from "@/lib/auth";

export async function GET(req: Request) {
  try {
    await requireAuth(); await requireActiveTier(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q");
  const examBoard = searchParams.get("board") ?? undefined;
  const subject = searchParams.get("subject") ?? undefined;
  const level = searchParams.get("level") ?? undefined;
  const mode = searchParams.get("mode") ?? "search";

  if (mode === "frequency" && examBoard && subject && level) {
    const freq = await getTopicFrequency(examBoard, subject, level);
    return NextResponse.json({ frequency: freq });
  }

  if (mode === "predictions" && examBoard && subject && level) {
    const predictions = await getPredictions(examBoard, subject, level);
    return NextResponse.json({ predictions });
  }

  if (!query) return NextResponse.json({ error: "Missing query" }, { status: 400 });

  const results = await searchByTopic(query, { level, examBoard, subject });
  return NextResponse.json({ results, count: results.length });
}
