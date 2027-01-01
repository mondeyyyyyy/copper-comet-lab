// GCE Guide scraper — CIE/Cambridge International papers
// Covers IGCSE, AS, A-Level (~7,000+ papers)
// Site structure: https://papers.gceguide.com/Cambridge%20IGCSE/<subject>/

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

function delay(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

async function fetchPage(url: string, retries = 2): Promise<string> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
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

const GCE_BASE = "https://papers.gceguide.com";

// IGCSE subjects with their folder codes
const IGCSE_SUBJECTS = [
  "Accounting (0452)", "Additional Mathematics (0606)", "Agriculture (0600)",
  "Arabic - First Language (0508)", "Art and Design (0400)", "Biology (0610)",
  "Business Studies (0450)", "Chemistry (0620)", "Chinese - First Language (0509)",
  "Computer Science (0478)", "Design and Technology (0445)", "Drama (0411)",
  "Economics (0455)", "English - First Language (0500)", "English - Second Language (0510)",
  "English Literature (0486)", "Environmental Management (0680)",
  "Food and Nutrition (0648)", "French - Foreign Language (0520)",
  "Geography (0460)", "German - Foreign Language (0525)", "Global Perspectives (0457)",
  "Hindi as a Second Language (0549)", "History (0470)",
  "ICT (0417)", "Information and Communication Technology (0417)",
  "Islamiyat (0493)", "Italian - Foreign Language (0535)",
  "Japanese - First Language (0507)", "Mathematics (0580)",
  "Mathematics - Additional (0606)", "Music (0410)",
  "Pakistan Studies (0448)", "Physical Education (0413)", "Physics (0625)",
  "Portuguese - First Language (0504)", "Religious Studies (0490)",
  "Sociology (0495)", "Spanish - Foreign Language (0530)",
  "Travel and Tourism (0471)", "Urdu as a Second Language (0539)",
  "World Literature (0408)",
];

const AS_A_LEVEL_SUBJECTS = [
  "Accounting (9706)", "Biology (9700)", "Business (9609)",
  "Chemistry (9701)", "Chinese (9715)", "Computer Science (9618)",
  "Design and Technology (9705)", "Digital Media and Design (9481)",
  "Drama (9482)", "Economics (9708)", "English - Language (9093)",
  "English - Literature (9695)", "Environmental Management (8291)",
  "French (9716)", "Geography (9696)", "German (9717)",
  "Global Perspectives and Research (9239)", "Hindi (9687)",
  "History (9489)", "Information Technology (9626)",
  "Islamic Studies (9488)", "Japanese (9281)", "Law (9084)",
  "Marine Science (9693)", "Mathematics (9709)",
  "Mathematics - Further (9231)", "Media Studies (9607)",
  "Music (9483)", "Physical Education (9396)", "Physics (9702)",
  "Portuguese (9718)", "Psychology (9990)", "Sociology (9699)",
  "Spanish (9719)", "Thinking Skills (9694)", "Travel and Tourism (9395)",
  "Urdu (9686)",
];

function parseGCEFilename(filename: string, subject: string, level: string): PaperEntry | null {
  // GCE Guide filenames look like: 0580_s23_qp_12.pdf or 9700_w22_ms_31.pdf
  const match = filename.match(/(\d{4})_([swm])(\d{2})_(qp|ms|er|gt|in|sp|ci|sf)_(\d{1,2})\.pdf/i);
  if (!match) return null;

  const [, code, sessionChar, yearShort, type, paperNum] = match;
  if (type !== "qp" && type !== "ms") return null;

  const yearFull = parseInt(yearShort) + 2000;
  if (yearFull < 2010 || yearFull > 2027) return null;

  const sessionMap: Record<string, string> = { s: "June", w: "November", m: "March" };
  const session = sessionMap[sessionChar] || "June";

  const subjectClean = subject.replace(/\s*\(\d+\)/, "");
  const url = `${GCE_BASE}/Cambridge%20${encodeURIComponent(level === "IGCSE" ? "IGCSE" : "International AS and A Level")}/${encodeURIComponent(subject)}/${filename}`;

  if (type === "qp") {
    const msFilename = filename.replace("_qp_", "_ms_");
    const msUrl = `${GCE_BASE}/Cambridge%20${encodeURIComponent(level === "IGCSE" ? "IGCSE" : "International AS and A Level")}/${encodeURIComponent(subject)}/${msFilename}`;
    return {
      examBoard: "CIE",
      subject: subjectClean,
      level,
      year: yearFull,
      session,
      paperNumber: `Paper ${paperNum}`,
      pdfUrl: url,
      markSchemeUrl: msUrl,
    };
  }

  return null;
}

export async function scrapeGCEGuide(): Promise<PaperEntry[]> {
  const entries: PaperEntry[] = [];

  // Scrape IGCSE
  console.log("  Scraping GCE Guide — IGCSE...");
  for (const subject of IGCSE_SUBJECTS) {
    const folderUrl = `${GCE_BASE}/Cambridge%20IGCSE/${encodeURIComponent(subject)}/`;
    const html = await fetchPage(folderUrl);
    if (!html) continue;

    const pdfRegex = /href="([^"]*\.pdf)"/gi;
    let m;
    while ((m = pdfRegex.exec(html)) !== null) {
      const filename = decodeURIComponent(m[1]).split("/").pop() || "";
      const entry = parseGCEFilename(filename, subject, "IGCSE");
      if (entry) entries.push(entry);
    }

    process.stdout.write(`    ${subject.replace(/\s*\(\d+\)/, "")}: ${entries.length} total\r`);
    await delay(600 + Math.random() * 400);
  }
  console.log(`\n  IGCSE: ${entries.length} papers`);

  // Scrape AS/A-Level
  const igcseCount = entries.length;
  console.log("  Scraping GCE Guide — AS/A-Level...");
  for (const subject of AS_A_LEVEL_SUBJECTS) {
    const folderUrl = `${GCE_BASE}/Cambridge%20International%20AS%20and%20A%20Level/${encodeURIComponent(subject)}/`;
    const html = await fetchPage(folderUrl);
    if (!html) continue;

    const pdfRegex = /href="([^"]*\.pdf)"/gi;
    let m;
    while ((m = pdfRegex.exec(html)) !== null) {
      const filename = decodeURIComponent(m[1]).split("/").pop() || "";
      const entry = parseGCEFilename(filename, subject, "A-Level");
      if (entry) entries.push(entry);
    }

    process.stdout.write(`    ${subject.replace(/\s*\(\d+\)/, "")}: ${entries.length - igcseCount} A-Level total\r`);
    await delay(600 + Math.random() * 400);
  }
  console.log(`\n  AS/A-Level: ${entries.length - igcseCount} papers`);

  return entries;
}
