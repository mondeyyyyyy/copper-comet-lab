import { NextResponse } from "next/server";
import { generatePaperCatalog, getPaperStats } from "@/lib/paper-scraper";
import { EXAM_BOARDS, GCSE_SUBJECTS, A_LEVEL_SUBJECTS, KS3_SUBJECTS } from "@/lib/paper-sources";
import { requireActiveTier } from "@/lib/auth";

export async function GET(req: Request) {
  try { await requireActiveTier(); } catch { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") ?? "stats";
  const board = searchParams.get("board");
  const level = searchParams.get("level");
  const subject = searchParams.get("subject");
  const year = searchParams.get("year");
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50"), 100);

  if (mode === "stats") {
    const stats = getPaperStats();
    return NextResponse.json(stats);
  }

  if (mode === "boards") {
    return NextResponse.json({
      boards: EXAM_BOARDS.map((b) => ({
        id: b,
        ks3Subjects: KS3_SUBJECTS[b]?.length ?? 0,
        gcseSubjects: GCSE_SUBJECTS[b]?.length ?? 0,
        aLevelSubjects: A_LEVEL_SUBJECTS[b]?.length ?? 0,
      })),
    });
  }

  if (mode === "subjects" && board) {
    return NextResponse.json({
      ks3: KS3_SUBJECTS[board] ?? [],
      gcse: GCSE_SUBJECTS[board] ?? [],
      aLevel: A_LEVEL_SUBJECTS[board] ?? [],
    });
  }

  let catalog = generatePaperCatalog();

  if (board) catalog = catalog.filter((p) => p.board === board);
  if (level) catalog = catalog.filter((p) => p.level === level);
  if (subject) catalog = catalog.filter((p) => p.subject.toLowerCase().includes(subject.toLowerCase()));
  if (year) catalog = catalog.filter((p) => p.year === parseInt(year));

  const total = catalog.length;
  const offset = (page - 1) * limit;
  const results = catalog.slice(offset, offset + limit);

  return NextResponse.json({
    results,
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}
