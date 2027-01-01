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

async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
  });
  if (!res.ok) return "";
  return res.text();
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
    for (const sub of subPages) {
      await delay(200);
      const subHtml = await fetchPage(sub);
      if (!subHtml) continue;

      const pdfRegex = /href="(https:\/\/pmt\.physicsandmathstutor\.com\/download\/[^"]*\.pdf)"/gi;
      while ((m = pdfRegex.exec(subHtml)) !== null) {
        parsePdfLink(m[1], page.subject, page.level, entries);
      }
    }

    await delay(500);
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
  if (year < 2015 || year > 2027) return;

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

async function main() {
  console.log("=== CONTRAIL PAST PAPER SCRAPER ===\n");
  console.log("Scraping physicsandmathstutor.com...\n");

  const entries = await scrapePMT();
  console.log(`\nTotal raw QP entries: ${entries.length}`);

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
