import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const BOARD_PATTERNS: [RegExp, string][] = [
  [/aqa\.org\.uk|\/aqa\//i, "AQA"],
  [/edexcel|pearson/i, "Edexcel"],
  [/ocr\.org\.uk|\/ocr\//i, "OCR"],
  [/wjec|eduqas/i, "WJEC"],
  [/cie|caie|cambridge/i, "CIE"],
  [/ccea/i, "CCEA"],
  [/sqa/i, "SQA"],
  [/\/aqa[-_]/i, "AQA"],
  [/\/edexcel[-_]/i, "Edexcel"],
  [/\/ocr[-_]/i, "OCR"],
];

async function main() {
  const unknowns = await prisma.$queryRawUnsafe<{ id: string; pdfUrl: string | null; markSchemeUrl: string | null }[]>(
    `SELECT id, "pdfUrl", "markSchemeUrl" FROM "PastPaper" WHERE "examBoard" = 'Unknown'`
  );

  console.log(`Found ${unknowns.length} papers with Unknown board`);
  let fixed = 0;
  let deleted = 0;

  for (const paper of unknowns) {
    const url = paper.pdfUrl || paper.markSchemeUrl || "";
    for (const [pattern, board] of BOARD_PATTERNS) {
      if (pattern.test(url)) {
        try {
          await prisma.$executeRawUnsafe(
            `UPDATE "PastPaper" SET "examBoard" = $1 WHERE id = $2`,
            board, paper.id
          );
          fixed++;
        } catch {
          await prisma.$executeRawUnsafe(
            `DELETE FROM "PastPaper" WHERE id = $1`,
            paper.id
          );
          deleted++;
        }
        break;
      }
    }
  }

  console.log(`Fixed ${fixed}, deleted ${deleted} dupes, ${unknowns.length - fixed - deleted} still unknown`);

  const remaining = await prisma.$queryRawUnsafe<{ examBoard: string; count: bigint }[]>(
    `SELECT "examBoard", COUNT(*) as count FROM "PastPaper" GROUP BY "examBoard" ORDER BY count DESC`
  );
  console.log("\nUpdated breakdown:");
  for (const r of remaining) {
    console.log(`  ${r.examBoard}: ${r.count}`);
  }

  await prisma.$disconnect();
}

main().catch(console.error);
