import { prisma } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";

type Props = { params: Promise<{ subject: string; year: string; paper: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { subject, year, paper } = await params;
  const formatted = subject.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    title: `${formatted} ${year} Paper ${paper} | GCSE Past Papers | Contrail`,
    description: `${formatted} GCSE ${year} Paper ${paper} with full AI-generated worked solutions. Step-by-step answers for every question.`,
  };
}

export default async function PaperDetailPage({ params }: Props) {
  const { subject, year, paper: paperNum } = await params;
  const formatted = subject.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const paperRecord = await prisma.pastPaper.findFirst({
    where: {
      subject: { equals: subject, mode: "insensitive" },
      year: parseInt(year),
      paperNumber: paperNum,
    },
    include: { solutions: { orderBy: { questionNumber: "asc" } } },
  });

  if (!paperRecord) {
    return (
      <div className="min-h-screen bg-[#09090b] text-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Paper not found</h1>
          <Link href={`/papers/${subject}`} className="text-[#6366f1] hover:underline">
            Back to {formatted} papers
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      <nav className="border-b border-white/10 px-6 py-4">
        <Link href="/" className="font-bold text-xl">
          <span className="text-[#6366f1]">Del</span>ta
        </Link>
      </nav>

      <main className="max-w-4xl mx-auto px-6 py-12">
        <div className="mb-4 text-sm text-white/40">
          <Link href={`/papers/${subject}`} className="hover:text-white/60">
            {formatted}
          </Link>
          {" / "}
          <span>{year}</span>
          {" / "}
          <span>Paper {paperNum}</span>
        </div>

        <h1 className="text-3xl font-bold mb-1">
          {paperRecord.examBoard} {formatted} {year}
        </h1>
        <p className="text-white/60 mb-8">
          Paper {paperNum}
          {` — ${paperRecord.solutions.length} solutions`}
        </p>

        {paperRecord.solutions.length > 0 ? (
          <div className="space-y-6">
            {paperRecord.solutions.map((sol) => (
              <div key={sol.id} className="border border-white/10 rounded-lg overflow-hidden">
                <div className="bg-white/5 px-4 py-3">
                  <span className="font-medium">Question {sol.questionNumber}</span>
                </div>
                <div className="p-4">
                  <div>
                    <h4 className="text-sm font-medium text-[#6366f1] mb-2">Worked Solution</h4>
                    <div
                      className="text-white/70 whitespace-pre-wrap leading-relaxed blur-sm hover:blur-none transition-all duration-300 cursor-pointer select-none"
                      title="Sign up to view solutions clearly"
                    >
                      {sol.solution}
                    </div>
                  </div>
                  {sol.markScheme && (
                    <div className="border-t border-white/10 pt-4 mt-4">
                      <h4 className="text-sm font-medium text-white/40 mb-2">Official Mark Scheme</h4>
                      <p
                        className="text-white/50 text-sm whitespace-pre-wrap blur-sm hover:blur-none transition-all duration-300 cursor-pointer select-none"
                        title="Sign up to view mark scheme clearly"
                      >
                        {sol.markScheme}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-12 border border-white/10 rounded-lg">
            <p className="text-white/40 mb-4">Solutions are being generated for this paper.</p>
            <p className="text-white/20 text-sm">Check back soon.</p>
          </div>
        )}

        <div className="mt-12 p-6 rounded-lg bg-[#6366f1]/10 border border-[#6366f1]/20 text-center">
          <h3 className="text-lg font-semibold mb-2">Want clear, unblurred solutions?</h3>
          <p className="text-white/60 mb-4">
            Sign up for Contrail to get full worked solutions, the AI solver, and homework automation.
          </p>
          <Link
            href="/register"
            className="inline-block bg-[#6366f1] text-white px-6 py-2 rounded-lg font-medium hover:bg-[#4f46e5] transition-colors"
          >
            Get Started
          </Link>
        </div>
      </main>
    </div>
  );
}
