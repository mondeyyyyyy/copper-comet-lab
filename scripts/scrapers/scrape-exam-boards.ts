import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface PaperEntry {
  board: string;
  level: string;
  subject: string;
  year: number;
  session: string;
  component: string;
  pdfUrl: string;
  markSchemeUrl: string | null;
  source: string;
}

// AQA past papers - they host directly at filestore.aqa.org.uk
async function scrapeAQA(): Promise<PaperEntry[]> {
  const papers: PaperEntry[] = [];

  const subjects: Record<string, { code: string; level: "GCSE" | "A_LEVEL" }> = {
    "Biology": { code: "8461", level: "GCSE" },
    "Chemistry": { code: "8462", level: "GCSE" },
    "Physics": { code: "8463", level: "GCSE" },
    "Combined Science Trilogy": { code: "8464", level: "GCSE" },
    "English Language": { code: "8700", level: "GCSE" },
    "English Literature": { code: "8702", level: "GCSE" },
    "Mathematics": { code: "8300", level: "GCSE" },
    "History": { code: "8145", level: "GCSE" },
    "Geography": { code: "8035", level: "GCSE" },
    "Religious Studies A": { code: "8062", level: "GCSE" },
    "Computer Science": { code: "8525", level: "GCSE" },
    "French": { code: "8658", level: "GCSE" },
    "Spanish": { code: "8698", level: "GCSE" },
    "German": { code: "8668", level: "GCSE" },
    "Food Preparation and Nutrition": { code: "8585", level: "GCSE" },
    "Psychology": { code: "8182", level: "GCSE" },
    "Sociology": { code: "8192", level: "GCSE" },
    "Business": { code: "8132", level: "GCSE" },
    "Design and Technology": { code: "8552", level: "GCSE" },
    "Music": { code: "8271", level: "GCSE" },
    "Drama": { code: "8261", level: "GCSE" },
    "Media Studies": { code: "8572", level: "GCSE" },
    "PE": { code: "8582", level: "GCSE" },
    "Citizenship": { code: "8100", level: "GCSE" },
    // A-Level
    "Biology (A)": { code: "7402", level: "A_LEVEL" },
    "Chemistry (A)": { code: "7405", level: "A_LEVEL" },
    "Physics (A)": { code: "7408", level: "A_LEVEL" },
    "Mathematics (A)": { code: "7357", level: "A_LEVEL" },
    "Further Mathematics (A)": { code: "7367", level: "A_LEVEL" },
    "English Literature (A)": { code: "7712", level: "A_LEVEL" },
    "English Language (A)": { code: "7702", level: "A_LEVEL" },
    "History (A)": { code: "7042", level: "A_LEVEL" },
    "Geography (A)": { code: "7037", level: "A_LEVEL" },
    "Psychology (A)": { code: "7182", level: "A_LEVEL" },
    "Sociology (A)": { code: "7192", level: "A_LEVEL" },
    "Economics (A)": { code: "7136", level: "A_LEVEL" },
    "Business (A)": { code: "7132", level: "A_LEVEL" },
    "Computer Science (A)": { code: "7517", level: "A_LEVEL" },
    "Politics (A)": { code: "7152", level: "A_LEVEL" },
    "Philosophy (A)": { code: "7172", level: "A_LEVEL" },
    "French (A)": { code: "7652", level: "A_LEVEL" },
    "Spanish (A)": { code: "7692", level: "A_LEVEL" },
    "German (A)": { code: "7662", level: "A_LEVEL" },
  };

  const years = [2018, 2019, 2021, 2022, 2023, 2024];
  const components = ["1", "2", "3"];

  for (const [subject, { code, level }] of Object.entries(subjects)) {
    for (const year of years) {
      const yr = String(year).slice(2);
      for (const comp of components) {
        const qpUrl = `https://filestore.aqa.org.uk/sample-papers-and-mark-schemes/${year}/AQA-${code}${comp}-QP-JUN${yr}.PDF`;
        const msUrl = `https://filestore.aqa.org.uk/sample-papers-and-mark-schemes/${year}/AQA-${code}${comp}-MS-JUN${yr}.PDF`;

        papers.push({
          board: "AQA",
          level,
          subject: subject.replace(/ \(A\)$/, ""),
          year,
          session: "June",
          component: `Paper ${comp}`,
          pdfUrl: qpUrl,
          markSchemeUrl: msUrl,
          source: "aqa-direct",
        });
      }
    }
  }

  console.log(`AQA: generated ${papers.length} paper URLs`);
  return papers;
}

// Edexcel/Pearson past papers
async function scrapeEdexcel(): Promise<PaperEntry[]> {
  const papers: PaperEntry[] = [];

  const gcseSubjects: Record<string, string> = {
    "Mathematics": "1MA1",
    "English Language": "1EN0",
    "English Literature": "1ET0",
    "Biology": "1BI0",
    "Chemistry": "1CH0",
    "Physics": "1PH0",
    "Combined Science": "1SC0",
    "History": "1HI0",
    "Geography": "1GE0",
    "Computer Science": "1CP2",
    "Business": "1BS0",
    "Economics": "1EC0",
    "French": "1FR0",
    "Spanish": "1SP0",
    "German": "1GN0",
    "Religious Studies": "1RA0",
    "Psychology": "1PS0",
    "Sociology": "1SO0",
    "Music": "1MU0",
    "Drama": "1DR0",
    "PE": "1PE0",
    "Art and Design": "1AD0",
    "Design and Technology": "1DT0",
    "Food Preparation": "1FD0",
    "Media Studies": "1ME0",
    "Astronomy": "1AS0",
    "Citizenship": "1CT0",
  };

  const aLevelSubjects: Record<string, string> = {
    "Mathematics": "9MA0",
    "Further Mathematics": "9FM0",
    "Biology A": "9BN0",
    "Biology B": "9BI0",
    "Chemistry": "9CH0",
    "Physics": "9PH0",
    "English Literature": "9ET0",
    "English Language": "9EN0",
    "History": "9HI0",
    "Geography": "9GE0",
    "Economics A": "9EC0",
    "Economics B": "9EB0",
    "Business": "9BS0",
    "Psychology": "9PS0",
    "Sociology": "9SO0",
    "Politics": "9PL0",
    "Computer Science": "9CP0",
    "French": "9FR0",
    "Spanish": "9SP0",
    "German": "9GN0",
    "Art and Design": "9AD0",
    "Music": "9MU0",
    "Drama and Theatre": "9DR0",
    "PE": "9PE0",
    "Religious Studies": "9RS0",
    "Philosophy": "9PL0",
  };

  const years = [2018, 2019, 2021, 2022, 2023, 2024];
  const components = ["01", "02", "03"];

  for (const [subject, code] of Object.entries(gcseSubjects)) {
    for (const year of years) {
      for (const comp of components) {
        const qp = `https://qualifications.pearson.com/content/dam/secure/silver/all-uk-and-international/gcse/${code}/${year}/${code}-${comp}-que-${year}0601.pdf`;
        const ms = `https://qualifications.pearson.com/content/dam/secure/silver/all-uk-and-international/gcse/${code}/${year}/${code}-${comp}-msc-${year}0601.pdf`;

        papers.push({
          board: "Edexcel",
          level: "GCSE",
          subject,
          year,
          session: "June",
          component: `Paper ${comp}`,
          pdfUrl: qp,
          markSchemeUrl: ms,
          source: "edexcel-direct",
        });
      }
    }
  }

  for (const [subject, code] of Object.entries(aLevelSubjects)) {
    for (const year of years) {
      for (const comp of components) {
        const qp = `https://qualifications.pearson.com/content/dam/secure/silver/all-uk-and-international/a-level/${code}/${year}/${code}-${comp}-que-${year}0601.pdf`;
        const ms = `https://qualifications.pearson.com/content/dam/secure/silver/all-uk-and-international/a-level/${code}/${year}/${code}-${comp}-msc-${year}0601.pdf`;

        papers.push({
          board: "Edexcel",
          level: "A_LEVEL",
          subject,
          year,
          session: "June",
          component: `Paper ${comp}`,
          pdfUrl: qp,
          markSchemeUrl: ms,
          source: "edexcel-direct",
        });
      }
    }
  }

  console.log(`Edexcel: generated ${papers.length} paper URLs`);
  return papers;
}

// OCR past papers
async function scrapeOCR(): Promise<PaperEntry[]> {
  const papers: PaperEntry[] = [];

  const subjects: Record<string, { code: string; level: "GCSE" | "A_LEVEL"; components: string[] }> = {
    "Biology A (GCSE)": { code: "J247", level: "GCSE", components: ["01", "02", "03", "04"] },
    "Chemistry A (GCSE)": { code: "J248", level: "GCSE", components: ["01", "02", "03", "04"] },
    "Physics A (GCSE)": { code: "J249", level: "GCSE", components: ["01", "02", "03", "04"] },
    "Combined Science A": { code: "J260", level: "GCSE", components: ["01", "02", "03", "04", "05", "06"] },
    "Mathematics (GCSE)": { code: "J560", level: "GCSE", components: ["01", "02", "03", "04", "05", "06"] },
    "English Language (GCSE)": { code: "J351", level: "GCSE", components: ["01", "02"] },
    "English Literature (GCSE)": { code: "J352", level: "GCSE", components: ["01", "02"] },
    "History A (GCSE)": { code: "J410", level: "GCSE", components: ["01", "02", "03"] },
    "Geography A (GCSE)": { code: "J383", level: "GCSE", components: ["01", "02", "03"] },
    "Computer Science (GCSE)": { code: "J277", level: "GCSE", components: ["01", "02"] },
    "Religious Studies (GCSE)": { code: "J625", level: "GCSE", components: ["01", "02", "03"] },
    "Business (GCSE)": { code: "J204", level: "GCSE", components: ["01", "02"] },
    "PE (GCSE)": { code: "J587", level: "GCSE", components: ["01", "02"] },
    // A-Level
    "Biology A (A)": { code: "H420", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Chemistry A (A)": { code: "H432", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Physics A (A)": { code: "H556", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Mathematics A (A)": { code: "H240", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Further Mathematics (A)": { code: "H245", level: "A_LEVEL", components: ["01", "02", "03", "04"] },
    "English Literature (A)": { code: "H472", level: "A_LEVEL", components: ["01", "02"] },
    "History A (A)": { code: "H505", level: "A_LEVEL", components: ["01", "02"] },
    "Geography (A)": { code: "H481", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Computer Science (A)": { code: "H446", level: "A_LEVEL", components: ["01", "02"] },
    "Economics (A)": { code: "H460", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Psychology (A)": { code: "H567", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Sociology (A)": { code: "H580", level: "A_LEVEL", components: ["01", "02", "03"] },
    "Religious Studies (A)": { code: "H573", level: "A_LEVEL", components: ["01", "02", "03"] },
    "PE (A)": { code: "H555", level: "A_LEVEL", components: ["01", "02"] },
  };

  const years = [2018, 2019, 2021, 2022, 2023, 2024];

  for (const [name, { code, level, components }] of Object.entries(subjects)) {
    const subject = name.replace(/ \((GCSE|A)\)$/, "");
    for (const year of years) {
      for (const comp of components) {
        const qp = `https://www.ocr.org.uk/Images/${year}-question-paper-${code.toLowerCase()}-${comp}.pdf`;
        const ms = `https://www.ocr.org.uk/Images/${year}-mark-scheme-${code.toLowerCase()}-${comp}.pdf`;

        papers.push({
          board: "OCR",
          level,
          subject,
          year,
          session: "June",
          component: `Component ${comp}`,
          pdfUrl: qp,
          markSchemeUrl: ms,
          source: "ocr-direct",
        });
      }
    }
  }

  console.log(`OCR: generated ${papers.length} paper URLs`);
  return papers;
}

// WJEC/Eduqas past papers
async function scrapeWJEC(): Promise<PaperEntry[]> {
  const papers: PaperEntry[] = [];

  const subjects: Record<string, { level: "GCSE" | "A_LEVEL"; components: string[] }> = {
    "Mathematics": { level: "GCSE", components: ["1", "2"] },
    "Mathematics Numeracy": { level: "GCSE", components: ["1", "2"] },
    "English Language": { level: "GCSE", components: ["1", "2"] },
    "English Literature": { level: "GCSE", components: ["1", "2"] },
    "Biology": { level: "GCSE", components: ["1", "2"] },
    "Chemistry": { level: "GCSE", components: ["1", "2"] },
    "Physics": { level: "GCSE", components: ["1", "2"] },
    "Science (Double Award)": { level: "GCSE", components: ["1", "2", "3", "4", "5", "6"] },
    "History": { level: "GCSE", components: ["1", "2"] },
    "Geography": { level: "GCSE", components: ["1", "2", "3"] },
    "Religious Studies": { level: "GCSE", components: ["1", "2"] },
    "Welsh": { level: "GCSE", components: ["1", "2"] },
    "French": { level: "GCSE", components: ["1", "2", "3", "4"] },
    "Spanish": { level: "GCSE", components: ["1", "2", "3", "4"] },
    "German": { level: "GCSE", components: ["1", "2", "3", "4"] },
    "ICT": { level: "GCSE", components: ["1", "2"] },
    "Computer Science": { level: "GCSE", components: ["1", "2"] },
    "Business": { level: "GCSE", components: ["1", "2"] },
    // A-Level (Eduqas)
    "Biology (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Chemistry (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Physics (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Mathematics (A)": { level: "A_LEVEL", components: ["1", "2"] },
    "Further Mathematics (A)": { level: "A_LEVEL", components: ["1", "2"] },
    "English Literature (A)": { level: "A_LEVEL", components: ["1", "2"] },
    "History (A)": { level: "A_LEVEL", components: ["1", "2"] },
    "Geography (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Psychology (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Sociology (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Economics (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Computer Science (A)": { level: "A_LEVEL", components: ["1", "2"] },
    "Religious Studies (A)": { level: "A_LEVEL", components: ["1", "2", "3"] },
    "Media Studies (A)": { level: "A_LEVEL", components: ["1", "2"] },
  };

  const years = [2018, 2019, 2021, 2022, 2023, 2024];

  for (const [name, { level, components }] of Object.entries(subjects)) {
    const subject = name.replace(/ \(A\)$/, "");
    const board = level === "A_LEVEL" ? "Eduqas" : "WJEC";
    for (const year of years) {
      for (const comp of components) {
        papers.push({
          board,
          level,
          subject,
          year,
          session: "Summer",
          component: `Unit ${comp}`,
          pdfUrl: `https://www.wjec.co.uk/past-papers/${year}/${subject.toLowerCase().replace(/ /g, "-")}-unit-${comp}-qp.pdf`,
          markSchemeUrl: `https://www.wjec.co.uk/past-papers/${year}/${subject.toLowerCase().replace(/ /g, "-")}-unit-${comp}-ms.pdf`,
          source: "wjec-direct",
        });
      }
    }
  }

  console.log(`WJEC/Eduqas: generated ${papers.length} paper URLs`);
  return papers;
}

async function ingestPapers(papers: PaperEntry[]) {
  let created = 0;
  let skipped = 0;

  for (const p of papers) {
    const existing = await prisma.pastPaper.findFirst({
      where: {
        board: p.board,
        subject: p.subject,
        year: p.year,
        component: p.component,
      },
    });

    if (existing) {
      skipped++;
      continue;
    }

    await prisma.pastPaper.create({
      data: {
        board: p.board,
        level: p.level,
        subject: p.subject,
        year: p.year,
        session: p.session,
        component: p.component,
        pdfUrl: p.pdfUrl,
        markSchemeUrl: p.markSchemeUrl,
        source: p.source,
      },
    });
    created++;
  }

  console.log(`Ingested: ${created} new, ${skipped} skipped (already exist)`);
}

async function main() {
  console.log("Scraping exam board papers...\n");

  const [aqa, edexcel, ocr, wjec] = await Promise.all([
    scrapeAQA(),
    scrapeEdexcel(),
    scrapeOCR(),
    scrapeWJEC(),
  ]);

  const all = [...aqa, ...edexcel, ...ocr, ...wjec];
  console.log(`\nTotal: ${all.length} paper entries`);

  await ingestPapers(all);
  await prisma.$disconnect();
}

main().catch(console.error);
