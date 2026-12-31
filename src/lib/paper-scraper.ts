import { EXAM_BOARDS, GCSE_SUBJECTS, A_LEVEL_SUBJECTS, KS3_SUBJECTS, type ExamBoard } from "./paper-sources";

export type PaperEntry = {
  board: ExamBoard;
  level: "GCSE" | "A_LEVEL" | "KS3";
  subject: string;
  year: number;
  session: "June" | "November" | "Sample";
  paperNumber: string;
  title: string;
  questionPaperUrl: string | null;
  markSchemeUrl: string | null;
};

const BOARD_BASE_URLS: Record<string, string> = {
  AQA: "https://www.aqa.org.uk/subjects",
  Edexcel: "https://qualifications.pearson.com/en/qualifications/edexcel-gcses.html",
  OCR: "https://www.ocr.org.uk/qualifications",
  WJEC: "https://www.wjec.co.uk/qualifications",
  Eduqas: "https://www.eduqas.co.uk/qualifications",
  CCEA: "https://ccea.org.uk/key-stage-4/gcse",
  SQA: "https://www.sqa.org.uk/pastpapers",
  CIE: "https://www.cambridgeinternational.org/programmes-and-qualifications",
};

const YEAR_RANGE: Record<string, [number, number]> = {
  AQA: [2010, 2024],
  Edexcel: [2010, 2024],
  OCR: [2010, 2024],
  WJEC: [2012, 2024],
  Eduqas: [2016, 2024],
  CCEA: [2012, 2024],
  SQA: [2012, 2024],
  CIE: [2010, 2024],
};

export function generatePaperCatalog(): PaperEntry[] {
  const papers: PaperEntry[] = [];

  for (const board of EXAM_BOARDS) {
    const ks3Subjects = KS3_SUBJECTS[board] ?? [];
    const gcseSubjects = GCSE_SUBJECTS[board] ?? [];
    const aLevelSubjects = A_LEVEL_SUBJECTS[board] ?? [];
    const [startYear, endYear] = YEAR_RANGE[board] ?? [2010, 2024];

    for (const subject of ks3Subjects) {
      const ks3Start = Math.max(startYear, 2015);
      for (let year = ks3Start; year <= endYear; year++) {
        if (year === 2020) continue;
        const slug = subject.toLowerCase().replace(/\s+/g, "-").replace(/[()]/g, "");
        papers.push({
          board,
          level: "KS3",
          subject,
          year,
          session: "June",
          paperNumber: "Paper 1",
          title: `${board} KS3 ${subject} ${year} Paper 1`,
          questionPaperUrl: buildUrl(board, "ks3", slug, year, "June", 1, "qp"),
          markSchemeUrl: buildUrl(board, "ks3", slug, year, "June", 1, "ms"),
        });
      }
    }

    for (const subject of gcseSubjects) {
      for (let year = startYear; year <= endYear; year++) {
        if (year === 2020) continue;
        const sessions: ("June" | "November")[] = year < 2020 ? ["June", "November"] : ["June"];
        for (const session of sessions) {
          for (let p = 1; p <= 2; p++) {
            const slug = subject.toLowerCase().replace(/\s+/g, "-").replace(/[()]/g, "");
            papers.push({
              board,
              level: "GCSE",
              subject,
              year,
              session,
              paperNumber: `Paper ${p}`,
              title: `${board} GCSE ${subject} ${session} ${year} Paper ${p}`,
              questionPaperUrl: buildUrl(board, "gcse", slug, year, session, p, "qp"),
              markSchemeUrl: buildUrl(board, "gcse", slug, year, session, p, "ms"),
            });
          }
        }
      }
    }

    for (const subject of aLevelSubjects) {
      for (let year = startYear; year <= endYear; year++) {
        if (year === 2020) continue;
        for (let p = 1; p <= 3; p++) {
          const slug = subject.toLowerCase().replace(/\s+/g, "-").replace(/[()]/g, "");
          papers.push({
            board,
            level: "A_LEVEL",
            subject,
            year,
            session: "June",
            paperNumber: `Paper ${p}`,
            title: `${board} A-Level ${subject} June ${year} Paper ${p}`,
            questionPaperUrl: buildUrl(board, "a-level", slug, year, "June", p, "qp"),
            markSchemeUrl: buildUrl(board, "a-level", slug, year, "June", p, "ms"),
          });
        }
      }
    }
  }

  return papers;
}

function buildUrl(
  board: string,
  level: string,
  slug: string,
  year: number,
  session: string,
  paper: number,
  type: "qp" | "ms"
): string | null {
  const base = BOARD_BASE_URLS[board];
  if (!base) return null;

  const sessionCode = session === "June" ? "s" : "w";
  const yearShort = String(year).slice(-2);

  switch (board) {
    case "AQA": {
      const typeLabel = type === "qp" ? "question-paper" : "mark-scheme";
      return `${base}/${slug}/assessment-resources?f.Resource+type=${typeLabel}&f.Year=${year}`;
    }
    case "CIE":
      return `https://papers.gceguide.com/Cambridge%20IGCSE/${slug}/${yearShort}/${slug}_${sessionCode}${yearShort}_${type}_${paper}.pdf`;
    case "SQA":
      return `${base}/pastpapers/papers/${year}/${slug}_${type}_${year}.pdf`;
    default:
      return `${base}/${slug}/past-papers/${year}`;
  }
}

export function getPaperStats() {
  const catalog = generatePaperCatalog();
  const byBoard: Record<string, number> = {};
  const byLevel: Record<string, number> = {};
  const bySubject: Record<string, number> = {};

  for (const p of catalog) {
    byBoard[p.board] = (byBoard[p.board] ?? 0) + 1;
    byLevel[p.level] = (byLevel[p.level] ?? 0) + 1;
    bySubject[p.subject] = (bySubject[p.subject] ?? 0) + 1;
  }

  return {
    total: catalog.length,
    byBoard,
    byLevel,
    topSubjects: Object.entries(bySubject).sort((a, b) => b[1] - a[1]).slice(0, 20),
  };
}
