import { prisma } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";

type Props = { params: Promise<{ subject: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { subject } = await params;
  const formatted = subject.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    title: `${formatted} GCSE Past Papers | Contrail`,
    description: `Free ${formatted} GCSE past papers with AI-generated worked solutions. All exam boards: AQA, Edexcel, OCR, WJEC.`,
  };
}

export default async function SubjectPapersPage({ params }: Props) {
  const { subject } = await params;
  const formatted = subject.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const papers = await prisma.pastPaper.findMany({
    where: { subject: { equals: subject, mode: "insensitive" } },
    orderBy: [{ year: "desc" }, { paperNumber: "asc" }],
    include: { _count: { select: { solutions: true } } },
  });

  const years = Array.from(new Set(papers.map((p) => p.year))).sort((a, b) => b - a);

  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      <nav className="border-b border-white/10 px-6 py-4">
        <Link href="/" className="font-bold text-xl">
          <span className="text-[#6366f1]">Del</span>ta
        </Link>
      </nav>

      <main className="max-w-4xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold mb-2">{formatted} GCSE Past Papers</h1>
        <p className="text-white/60 mb-8">
          Every {formatted} paper with AI-generated worked solutions. Sign up for full access.
        </p>

        {years.map((year) => (
          <div key={year} className="mb-8">
            <h2 className="text-xl font-semibold mb-3 text-[#6366f1]">{year}</h2>
            <div className="grid gap-3">
              {papers
                .filter((p) => p.year === year)
                .map((p) => (
                  <Link
                    key={p.id}
                    href={`/papers/${subject}/${year}/${p.paperNumber}`}
                    className="block p-4 rounded-lg border border-white/10 hover:border-[#6366f1]/50 transition-colors"
                  >
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-medium">{p.examBoard}</span>
                        <span className="text-white/60 ml-2">Paper {p.paperNumber}</span>
                      </div>
                      <span className="text-xs bg-[#6366f1]/20 text-[#6366f1] px-2 py-1 rounded">
                        {p._count.solutions} solutions
                      </span>
                    </div>
                  </Link>
                ))}
            </div>
          </div>
        ))}

        {papers.length === 0 && (
          <p className="text-white/40 text-center py-12">No papers found for {formatted}. Check back soon.</p>
        )}

        <div className="mt-12 p-6 rounded-lg bg-[#6366f1]/10 border border-[#6366f1]/20 text-center">
          <h3 className="text-lg font-semibold mb-2">Want AI-solved answers?</h3>
          <p className="text-white/60 mb-4">Sign up for Contrail to get full worked solutions for every question.</p>
          <Link href="/register" className="inline-block bg-[#6366f1] text-white px-6 py-2 rounded-lg font-medium hover:bg-[#4f46e5] transition-colors">
            Get Started
          </Link>
        </div>
      </main>
    </div>
  );
}
