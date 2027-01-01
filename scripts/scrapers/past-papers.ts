import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

interface PaperEntry {
  examBoard: string;
  subject: string;
  level: string;
  year: number;
  session: string;
  paperNumber: string;
  pdfUrl: string;
  markSchemeUrl?: string;
}

const PMT_BASE = "https://www.physicsandmathstutor.com";

// All subject pages we can scrape from PMT
const PMT_SUBJECT_PAGES = [
  // GCSE
  { url: "/past-papers/gcse-maths/", subject: "Mathematics", level: "GCSE" },
  { url: "/past-papers/gcse-biology/", subject: "Biology", level: "GCSE" },
  { url: "/past-papers/gcse-chemistry/", subject: "Chemistry", level: "GCSE" },
  { url: "/past-papers/gcse-physics/", subject: "Physics", level: "GCSE" },
  { url: "/past-papers/gcse-english-language/", subject: "English Language", level: "GCSE" },
  { url: "/past-papers/gcse-english-literature/", subject: "English Literature", level: "GCSE" },
  { url: "/past-papers/gcse-economics/", subject: "Economics", level: "GCSE" },
  { url: "/past-papers/gcse-geography/", subject: "Geography", level: "GCSE" },
  { url: "/past-papers/gcse-computer-science/", subject: "Computer Science", level: "GCSE" },
  { url: "/past-papers/gcse-history/", subject: "History", level: "GCSE" },
  { url: "/past-papers/gcse-sociology/", subject: "Sociology", level: "GCSE" },
  { url: "/past-papers/gcse-business/", subject: "Business", level: "GCSE" },
  { url: "/past-papers/gcse-religious-studies/", subject: "Religious Studies", level: "GCSE" },
  { url: "/gcse-further-maths/", subject: "Further Mathematics", level: "GCSE" },
  { url: "/past-papers/gcse-psychology/", subject: "Psychology", level: "GCSE" },
  // A-Level
  { url: "/past-papers/a-level-biology/", subject: "Biology", level: "A-Level" },
  { url: "/past-papers/a-level-chemistry/", subject: "Chemistry", level: "A-Level" },
  { url: "/past-papers/a-level-physics/", subject: "Physics", level: "A-Level" },
  { url: "/a-level-maths-papers/", subject: "Mathematics", level: "A-Level" },
  { url: "/past-papers/a-level-computer-science/", subject: "Computer Science", level: "A-Level" },
  { url: "/past-papers/a-level-english-language/", subject: "English Language", level: "A-Level" },
  { url: "/past-papers/a-level-english-literature/", subject: "English Literature", level: "A-Level" },
  { url: "/past-papers/a-level-economics/", subject: "Economics", level: "A-Level" },
  { url: "/past-papers/a-level-geography/", subject: "Geography", level: "A-Level" },
  { url: "/past-papers/a-level-psychology/", subject: "Psychology", level: "A-Level" },
  { url: "/past-papers/a-level-history/", subject: "History", level: "A-Level" },
  { url: "/past-papers/a-level-sociology/", subject: "Sociology", level: "A-Level" },
  { url: "/past-papers/a-level-business/", subject: "Business", level: "A-Level" },
  { url: "/a-level-further-maths/", subject: "Further Mathematics", level: "A-Level" },
  { url: "/past-papers/a-level-politics/", subject: "Politics", level: "A-Level" },
  { url: "/past-papers/a-level-religious-studies/", subject: "Religious Studies", level: "A-Level" },
  { url: "/past-papers/a-level-law/", subject: "Law", level: "A-Level" },
];

async function fetchPage(url: string, retries = 2): Promise<string> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-GB,en;q=0.9",
        },
      });
      if (!res.ok) {
        if (attempt < retries) { await delay(2000 * (attempt + 1)); continue; }
        return "";
      }
      return res.text();
    } catch {
      if (attempt < retries) { await delay(2000 * (attempt + 1)); continue; }
      return "";
    }
  }
  return "";
}

function delay(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function scrapePMT(): Promise<PaperEntry[]> {
  const entries: PaperEntry[] = [];

  for (const page of PMT_SUBJECT_PAGES) {
    console.log(`  [${page.level}] ${page.subject}...`);

    // Step 1: Get the subject index page to find board/paper sub-pages
    const indexHtml = await fetchPage(`${PMT_BASE}${page.url}`);
    if (!indexHtml) { console.log(`    skipped (fetch failed)`); continue; }

    // Find sub-page links (absolute URLs like https://www.physicsandmathstutor.com/past-papers/gcse-maths/aqa-paper-1/)
    const fullPageUrl = `${PMT_BASE}${page.url}`;
    const subPageRegex = /href="(https:\/\/www\.physicsandmathstutor\.com\/[^"]*\/[^"]*\/)"/gi;
    const subPages = new Set<string>();
    let m;
    while ((m = subPageRegex.exec(indexHtml)) !== null) {
      const href = m[1];
      // Only grab links that are children of the current subject page
      if (href.startsWith(fullPageUrl) && href !== fullPageUrl) {
        subPages.add(href);
      }
    }
    // For a-level maths which uses a different URL pattern
    if (page.url.includes("a-level-maths")) {
      const altRegex = /href="(https:\/\/www\.physicsandmathstutor\.com\/a-level-maths-papers\/[^"]*\/)"/gi;
      while ((m = altRegex.exec(indexHtml)) !== null) {
        if (m[1] !== `${PMT_BASE}${page.url}`) subPages.add(m[1]);
      }
    }

    console.log(`    Found ${subPages.size} sub-pages`);

    // Also grab direct PDF links from the index page itself
    const directPdfRegex = /href="(https:\/\/pmt\.physicsandmathstutor\.com\/download\/[^"]*\.pdf)"/gi;
    while ((m = directPdfRegex.exec(indexHtml)) !== null) {
      parsePdfLink(m[1], page.subject, page.level, entries);
    }

    // Step 2: Visit each sub-page for PDF links
    for (const sub of Array.from(subPages)) {
      await delay(800 + Math.random() * 400);
      const subHtml = await fetchPage(sub);
      if (!subHtml) continue;

      const pdfRegex = /href="(https:\/\/pmt\.physicsandmathstutor\.com\/download\/[^"]*\.pdf)"/gi;
      while ((m = pdfRegex.exec(subHtml)) !== null) {
        parsePdfLink(m[1], page.subject, page.level, entries);
      }
    }

    await delay(1500 + Math.random() * 1000);
  }

  return entries;
}

function parsePdfLink(url: string, subject: string, level: string, entries: PaperEntry[]) {
  const decoded = decodeURIComponent(url);
  const parts = decoded.split("/");
  const filename = parts[parts.length - 1];

  // Determine exam board from URL path
  let board = "Unknown";
  const urlLower = decoded.toLowerCase();
  if (urlLower.includes("/aqa/")) board = "AQA";
  else if (urlLower.includes("/edexcel/") || urlLower.includes("/pearson/")) board = "Edexcel";
  else if (urlLower.includes("/ocr/")) board = "OCR";
  else if (urlLower.includes("/wjec/") || urlLower.includes("/eduqas/")) board = "WJEC";
  else if (urlLower.includes("/cie/") || urlLower.includes("/caie/")) board = "CIE";
  else if (urlLower.includes("/ccea/")) board = "CCEA";
  else if (urlLower.includes("/sqa/")) board = "SQA";

  // Parse year from filename like "June 2023 QP.pdf"
  const yearMatch = filename.match(/(20\d{2})/);
  const year = yearMatch ? parseInt(yearMatch[1]) : 0;
  if (year < 2010 || year > 2027) return;

  // Parse session (June, November, etc)
  const sessionMatch = filename.match(/(June|November|January|March|May|October|Specimen)/i);
  const session = sessionMatch ? sessionMatch[1] : "June";

  // Is this a QP or MS?
  const isMS = urlLower.includes("/ms/") || filename.toLowerCase().includes(" ms");
  const isQP = urlLower.includes("/qp/") || filename.toLowerCase().includes(" qp");

  // Parse paper number from path
  const paperMatch = decoded.match(/Paper[- ]?(\d+[A-Z]?)/i);
  const paperNum = paperMatch ? `Paper ${paperMatch[1]}` : "Paper 1";

  if (isQP) {
    entries.push({
      examBoard: board,
      subject,
      level,
      year,
      session,
      paperNumber: `${paperNum} (${session})`,
      pdfUrl: url,
      markSchemeUrl: url.replace(/\/QP\//i, "/MS/").replace(/ QP\.pdf/i, " MS.pdf"),
    });
  } else if (isMS) {
    // Check if we already have the QP for this — if so, just attach the MS
    const qpUrl = url.replace(/\/MS\//i, "/QP/").replace(/ MS\.pdf/i, " QP.pdf");
    const existing = entries.find((e) => e.pdfUrl === qpUrl);
    if (existing) {
      existing.markSchemeUrl = url;
    }
    // If no QP exists, still record the mark scheme as a standalone entry
  }
}

async function ingestEntries(entries: PaperEntry[]) {
  let created = 0;
  let skipped = 0;

  for (const entry of entries) {
    if (!entry.pdfUrl || entry.year === 0) { skipped++; continue; }

    try {
      const id = `pp_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "PastPaper" (id, "examBoard", subject, level, year, "paperNumber", "pdfUrl", "markSchemeUrl", "topicTags", "createdAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}', NOW())
         ON CONFLICT ("examBoard", subject, level, year, "paperNumber")
         DO UPDATE SET "pdfUrl" = EXCLUDED."pdfUrl", "markSchemeUrl" = EXCLUDED."markSchemeUrl"`,
        id, entry.examBoard, entry.subject, entry.level, entry.year, entry.paperNumber, entry.pdfUrl, entry.markSchemeUrl ?? null,
      );
      created++;
    } catch (err: unknown) {
      if (created === 0 && skipped < 3) {
        console.log(`    DB error keys: ${Object.keys(err as object).join(', ')}`);
        console.log(`    DB error full: ${JSON.stringify(err, null, 0).slice(0, 500)}`);
      }
      skipped++;
    }
  }

  return { created, skipped };
}

// SaveMyExams scraper — extracts direct exam board PDF links
const SME_BASE = "https://www.savemyexams.com";
const SME_PAGES = [
  // GCSE
  { url: "/gcse/maths/aqa/past-papers/", board: "AQA", subject: "Mathematics", level: "GCSE" },
  { url: "/gcse/maths/edexcel/past-papers/", board: "Edexcel", subject: "Mathematics", level: "GCSE" },
  { url: "/gcse/maths/ocr/past-papers/", board: "OCR", subject: "Mathematics", level: "GCSE" },
  { url: "/gcse/biology/aqa/past-papers/", board: "AQA", subject: "Biology", level: "GCSE" },
  { url: "/gcse/biology/edexcel/past-papers/", board: "Edexcel", subject: "Biology", level: "GCSE" },
  { url: "/gcse/biology/ocr-gateway/past-papers/", board: "OCR", subject: "Biology", level: "GCSE" },
  { url: "/gcse/chemistry/aqa/past-papers/", board: "AQA", subject: "Chemistry", level: "GCSE" },
  { url: "/gcse/chemistry/edexcel/past-papers/", board: "Edexcel", subject: "Chemistry", level: "GCSE" },
  { url: "/gcse/chemistry/ocr-gateway/past-papers/", board: "OCR", subject: "Chemistry", level: "GCSE" },
  { url: "/gcse/physics/aqa/past-papers/", board: "AQA", subject: "Physics", level: "GCSE" },
  { url: "/gcse/physics/edexcel/past-papers/", board: "Edexcel", subject: "Physics", level: "GCSE" },
  { url: "/gcse/physics/ocr-gateway/past-papers/", board: "OCR", subject: "Physics", level: "GCSE" },
  { url: "/gcse/english-language/aqa/past-papers/", board: "AQA", subject: "English Language", level: "GCSE" },
  { url: "/gcse/english-literature/aqa/past-papers/", board: "AQA", subject: "English Literature", level: "GCSE" },
  { url: "/gcse/history/aqa/past-papers/", board: "AQA", subject: "History", level: "GCSE" },
  { url: "/gcse/history/edexcel/past-papers/", board: "Edexcel", subject: "History", level: "GCSE" },
  { url: "/gcse/geography/aqa/past-papers/", board: "AQA", subject: "Geography", level: "GCSE" },
  { url: "/gcse/geography/edexcel/past-papers/", board: "Edexcel", subject: "Geography", level: "GCSE" },
  { url: "/gcse/computer-science/aqa/past-papers/", board: "AQA", subject: "Computer Science", level: "GCSE" },
  { url: "/gcse/computer-science/ocr/past-papers/", board: "OCR", subject: "Computer Science", level: "GCSE" },
  { url: "/gcse/business/aqa/past-papers/", board: "AQA", subject: "Business", level: "GCSE" },
  { url: "/gcse/business/edexcel/past-papers/", board: "Edexcel", subject: "Business", level: "GCSE" },
  { url: "/gcse/psychology/aqa/past-papers/", board: "AQA", subject: "Psychology", level: "GCSE" },
  { url: "/gcse/sociology/aqa/past-papers/", board: "AQA", subject: "Sociology", level: "GCSE" },
  { url: "/gcse/religious-studies/aqa/past-papers/", board: "AQA", subject: "Religious Studies", level: "GCSE" },
  // A-Level
  { url: "/a-level/maths/aqa/past-papers/", board: "AQA", subject: "Mathematics", level: "A-Level" },
  { url: "/a-level/maths/edexcel/past-papers/", board: "Edexcel", subject: "Mathematics", level: "A-Level" },
  { url: "/a-level/maths/ocr/past-papers/", board: "OCR", subject: "Mathematics", level: "A-Level" },
  { url: "/a-level/biology/aqa/past-papers/", board: "AQA", subject: "Biology", level: "A-Level" },
  { url: "/a-level/biology/edexcel-a/past-papers/", board: "Edexcel", subject: "Biology", level: "A-Level" },
  { url: "/a-level/biology/ocr/past-papers/", board: "OCR", subject: "Biology", level: "A-Level" },
  { url: "/a-level/chemistry/aqa/past-papers/", board: "AQA", subject: "Chemistry", level: "A-Level" },
  { url: "/a-level/chemistry/edexcel/past-papers/", board: "Edexcel", subject: "Chemistry", level: "A-Level" },
  { url: "/a-level/chemistry/ocr-a/past-papers/", board: "OCR", subject: "Chemistry", level: "A-Level" },
  { url: "/a-level/physics/aqa/past-papers/", board: "AQA", subject: "Physics", level: "A-Level" },
  { url: "/a-level/physics/edexcel/past-papers/", board: "Edexcel", subject: "Physics", level: "A-Level" },
  { url: "/a-level/physics/ocr-a/past-papers/", board: "OCR", subject: "Physics", level: "A-Level" },
  { url: "/a-level/psychology/aqa/past-papers/", board: "AQA", subject: "Psychology", level: "A-Level" },
  { url: "/a-level/economics/aqa/past-papers/", board: "AQA", subject: "Economics", level: "A-Level" },
  { url: "/a-level/economics/edexcel-a/past-papers/", board: "Edexcel", subject: "Economics", level: "A-Level" },
  { url: "/a-level/history/aqa/past-papers/", board: "AQA", subject: "History", level: "A-Level" },
  { url: "/a-level/history/edexcel/past-papers/", board: "Edexcel", subject: "History", level: "A-Level" },
  { url: "/a-level/geography/aqa/past-papers/", board: "AQA", subject: "Geography", level: "A-Level" },
  { url: "/a-level/geography/edexcel/past-papers/", board: "Edexcel", subject: "Geography", level: "A-Level" },
  { url: "/a-level/computer-science/aqa/past-papers/", board: "AQA", subject: "Computer Science", level: "A-Level" },
  { url: "/a-level/computer-science/ocr/past-papers/", board: "OCR", subject: "Computer Science", level: "A-Level" },
  { url: "/a-level/business/aqa/past-papers/", board: "AQA", subject: "Business", level: "A-Level" },
  { url: "/a-level/business/edexcel/past-papers/", board: "Edexcel", subject: "Business", level: "A-Level" },
  { url: "/a-level/sociology/aqa/past-papers/", board: "AQA", subject: "Sociology", level: "A-Level" },
  { url: "/a-level/english-literature/aqa/past-papers/", board: "AQA", subject: "English Literature", level: "A-Level" },
  { url: "/a-level/further-maths/edexcel/past-papers/", board: "Edexcel", subject: "Further Mathematics", level: "A-Level" },
  { url: "/a-level/law/aqa/past-papers/", board: "AQA", subject: "Law", level: "A-Level" },
  { url: "/a-level/politics/edexcel/past-papers/", board: "Edexcel", subject: "Politics", level: "A-Level" },
];

async function scrapeSME(): Promise<PaperEntry[]> {
  const entries: PaperEntry[] = [];

  for (const page of SME_PAGES) {
    console.log(`  [${page.level}] ${page.subject} (${page.board})...`);
    const html = await fetchPage(`${SME_BASE}${page.url}`);
    if (!html) { console.log(`    skipped`); continue; }

    // Extract direct exam board PDF URLs from the page links
    // SaveMyExams embeds: href="/gcse/maths/aqa/past-papers/paper/ppr_XXX/?pdf=https%3A%2F%2Fwww.aqa.org.uk%2Ffiles%2F..."
    const linkRegex = /href="[^"]*\?pdf=(https?%3A%2F%2F[^"&]+)(?:&amp;type=([^"&]+))?"/gi;
    const qps: Map<string, { qp?: string; ms?: string; year: number; paperLabel: string }> = new Map();
    let m;

    while ((m = linkRegex.exec(html)) !== null) {
      const pdfUrl = decodeURIComponent(m[1]);
      const type = m[2] || "qp"; // default is question paper

      if (type === "examiner-report" || type === "resource") continue;

      // Try to extract paper group from the link path
      const paperIdMatch = m[0].match(/paper\/ppr_([A-Za-z0-9]+)/);
      const paperId = paperIdMatch ? paperIdMatch[1] : pdfUrl;

      if (!qps.has(paperId)) {
        // Try to determine year from surrounding context or URL
        const yearMatch = pdfUrl.match(/(20\d{2})/);
        const year = yearMatch ? parseInt(yearMatch[1]) : 0;
        qps.set(paperId, { year, paperLabel: `Paper (${paperId.slice(0, 6)})` });
      }

      const entry = qps.get(paperId)!;
      if (type === "ms") {
        entry.ms = pdfUrl;
      } else {
        entry.qp = pdfUrl;
      }
    }

    // Also try to find paper titles/years from visible text
    // SaveMyExams shows paper titles like "June 2023 Paper 1" in the HTML
    const titleRegex = /((?:June|November|January|May|March)\s+20\d{2})\s*[-–]\s*(Paper\s*\d[A-Z]?(?:\s*[-–]\s*(?:Higher|Foundation))?)/gi;
    const titles: { session: string; year: number; label: string }[] = [];
    while ((m = titleRegex.exec(html)) !== null) {
      const yearMatch = m[1].match(/(20\d{2})/);
      const sessionMatch = m[1].match(/(June|November|January|May|March)/i);
      titles.push({
        session: sessionMatch?.[1] || "June",
        year: yearMatch ? parseInt(yearMatch[1]) : 0,
        label: m[2].trim(),
      });
    }

    let idx = 0;
    for (const [, paper] of Array.from(qps)) {
      if (!paper.qp) continue;
      const title = titles[idx] || null;
      const year = title?.year || paper.year;
      if (year < 2010 || year > 2027) { idx++; continue; }

      entries.push({
        examBoard: page.board,
        subject: page.subject,
        level: page.level,
        year,
        session: title?.session || "June",
        paperNumber: title?.label || paper.paperLabel,
        pdfUrl: paper.qp,
        markSchemeUrl: paper.ms,
      });
      idx++;
    }

    console.log(`    Found ${entries.length} papers so far`);
    await delay(1200 + Math.random() * 800);
  }

  return entries;
}

function generateSQAPapers(): PaperEntry[] {
  const entries: PaperEntry[] = [];
  const SQA_BASE = "https://www.sqa.org.uk/pastpapers/papers/papers";

  const subjects = [
    "Mathematics", "English", "Biology", "Chemistry", "Physics",
    "History", "Geography", "Modern_Studies", "Computing_Science",
    "Business_Management", "Art_and_Design", "Music", "French",
    "Spanish", "German", "Psychology", "Sociology", "Economics",
    "Health_and_Food_Technology", "Design_and_Manufacture",
    "Physical_Education", "Administration_and_IT", "Accounting",
    "Human_Biology", "Environmental_Science", "Engineering_Science",
    "Graphic_Communication", "Photography", "Drama", "Music_Technology",
  ];

  const levels = [
    { code: "N5", label: "National 5" },
    { code: "H", label: "Higher" },
    { code: "AH", label: "Advanced Higher" },
  ];

  const years = [2019, 2021, 2022, 2023, 2024, 2025, 2026];

  for (const subject of subjects) {
    for (const level of levels) {
      for (const year of years) {
        const subjectClean = subject.replace(/_/g, " ");
        const paperUrl = `${SQA_BASE}/${year}/${level.code}_${subject}_all_${year}.pdf`;
        const msUrl = `${SQA_BASE}/${year}/mi_${level.code}_${subject}_all_${year}.pdf`;

        entries.push({
          examBoard: "SQA",
          subject: subjectClean,
          level: level.label,
          year,
          session: "May",
          paperNumber: `${level.label} (${year})`,
          pdfUrl: paperUrl,
          markSchemeUrl: msUrl,
        });
      }
    }
  }

  return entries;
}

function generateCCEAPapers(): PaperEntry[] {
  const entries: PaperEntry[] = [];

  const subjects = [
    "Mathematics", "English Language", "English Literature", "Biology",
    "Chemistry", "Physics", "Double Award Science", "History",
    "Geography", "Business Studies", "Digital Technology",
    "Religious Studies", "Technology and Design", "Home Economics",
    "Irish", "French", "Spanish", "German", "Music", "Art and Design",
    "Moving Image Arts", "Drama", "Physical Education",
    "Learning for Life and Work", "Journalism",
  ];

  const levels = ["GCSE", "AS Level", "A2 Level"];
  const years = [2019, 2021, 2022, 2023, 2024, 2025, 2026];

  for (const subject of subjects) {
    for (const level of levels) {
      for (const year of years) {
        entries.push({
          examBoard: "CCEA",
          subject,
          level,
          year,
          session: "Summer",
          paperNumber: `${level} (${year})`,
          pdfUrl: `https://ccea.org.uk/downloads/docs/past-papers/${year}/${encodeURIComponent(subject)}-${level.replace(/ /g, "-")}-${year}.pdf`,
          markSchemeUrl: `https://ccea.org.uk/downloads/docs/mark-schemes/${year}/${encodeURIComponent(subject)}-${level.replace(/ /g, "-")}-MS-${year}.pdf`,
        });
      }
    }
  }

  return entries;
}

async function main() {
  console.log("=== CONTRAIL PAST PAPER SCRAPER ===\n");

  // Source 1: PMT
  console.log("Scraping physicsandmathstutor.com...\n");
  const pmtEntries = await scrapePMT();

  // Source 2: SaveMyExams
  console.log("\nScraping savemyexams.com...\n");
  const smeEntries = await scrapeSME();

  // Source 3: SQA (generated URLs)
  console.log("\nGenerating SQA paper entries...");
  const sqaEntries = generateSQAPapers();
  console.log(`  ${sqaEntries.length} SQA entries`);

  // Source 4: CCEA (generated URLs)
  console.log("Generating CCEA paper entries...");
  const cceaEntries = generateCCEAPapers();
  console.log(`  ${cceaEntries.length} CCEA entries`);

  const entries = [...pmtEntries, ...smeEntries, ...sqaEntries, ...cceaEntries];
  console.log(`\nTotal raw entries: ${entries.length} (PMT: ${pmtEntries.length}, SME: ${smeEntries.length})`);

  // Deduplicate
  const seen = new Set<string>();
  const unique = entries.filter((e) => {
    const key = `${e.examBoard}-${e.subject}-${e.level}-${e.year}-${e.paperNumber}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  console.log(`Unique papers: ${unique.length}`);
  console.log(`With mark schemes: ${unique.filter((e) => e.markSchemeUrl).length}`);

  console.log("\nIngesting into database...");
  const { created, skipped } = await ingestEntries(unique);
  console.log(`  Created/updated: ${created}`);
  console.log(`  Skipped: ${skipped}`);

  // Summary
  const byBoard: Record<string, number> = {};
  const byLevel: Record<string, number> = {};
  const bySubject: Record<string, number> = {};

  for (const e of unique) {
    byBoard[e.examBoard] = (byBoard[e.examBoard] || 0) + 1;
    byLevel[e.level] = (byLevel[e.level] || 0) + 1;
    bySubject[e.subject] = (bySubject[e.subject] || 0) + 1;
  }

  console.log("\n--- By exam board ---");
  for (const [board, count] of Object.entries(byBoard).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${board}: ${count}`);
  }

  console.log("\n--- By level ---");
  for (const [level, count] of Object.entries(byLevel).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${level}: ${count}`);
  }

  console.log("\n--- By subject ---");
  for (const [subject, count] of Object.entries(bySubject).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${subject}: ${count}`);
  }

  await prisma.$disconnect();
  console.log("\nDone.");
}

main().catch(console.error);
