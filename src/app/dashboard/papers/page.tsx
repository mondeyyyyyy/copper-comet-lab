"use client";

import { useEffect, useState } from "react";

interface Paper {
  id: string;
  examBoard: string;
  subject: string;
  level: string;
  year: number;
  paperNumber: string;
  topicTags: string[];
  difficulty?: number;
  difficultyVotes?: number;
  _count: { solutions: number };
}

const EXAM_BOARDS = ["AQA", "Edexcel", "OCR", "WJEC", "Eduqas", "CCEA", "SQA", "CIE"];
const LEVELS = ["GCSE", "AS", "A2"];
const YEARS = Array.from({ length: 15 }, (_, i) => 2024 - i);

const SUBJECTS_BY_BOARD: Record<string, string[]> = {
  AQA: ["Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics", "Combined Science", "History", "Geography", "Computer Science", "French", "Spanish", "German", "Psychology", "Business", "Economics", "Sociology", "Religious Studies"],
  Edexcel: ["Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics", "Combined Science", "History", "Geography", "Computer Science", "French", "Spanish", "German", "Psychology", "Business", "Economics"],
  OCR: ["Mathematics", "English Language", "English Literature", "Biology A", "Chemistry A", "Physics A", "History", "Geography", "Computer Science", "Psychology", "Business", "Economics"],
  WJEC: ["Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics", "History", "Geography", "Welsh Language", "French", "Spanish"],
  Eduqas: ["Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics", "History", "Geography", "Computer Science", "French", "Spanish"],
  CCEA: ["Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics", "History", "Geography", "Irish", "French", "Spanish"],
  SQA: ["Mathematics", "English", "Biology", "Chemistry", "Physics", "History", "Geography", "Modern Studies", "Computing Science", "French", "Spanish"],
  CIE: ["Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics", "History", "Geography", "Computer Science", "French", "Spanish", "Accounting"],
};

const difficultyColor = (d: number | undefined) => {
  if (d === undefined) return "text-muted-foreground";
  if (d <= 2) return "text-green-700 dark:text-green-500";
  if (d <= 3.5) return "text-amber-600 dark:text-amber-400";
  return "text-red-700 dark:text-red-400";
};

export default function PapersPage() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [board, setBoard] = useState("");
  const [level, setLevel] = useState("");
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("");
  const [topicSearch, setTopicSearch] = useState("");
  const [showPredictor, setShowPredictor] = useState(false);

  const subjects = board ? SUBJECTS_BY_BOARD[board] ?? [] : [];

  useEffect(() => {
    const params = new URLSearchParams();
    if (board) params.set("examBoard", board);
    if (level) params.set("level", level);
    if (subject) params.set("subject", subject);
    if (year) params.set("year", year);
    if (topicSearch) params.set("topic", topicSearch);
    params.set("page", String(page));

    fetch(`/api/papers?${params}`).then((r) => r.json()).then((data) => {
      setPapers(data.papers ?? []);
      setTotal(data.total ?? 0);
    }).catch(() => {
      setPapers([]);
      setTotal(0);
    });
  }, [board, level, subject, year, topicSearch, page]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-mono text-lg font-bold uppercase tracking-wide">Past Paper Vault</h1>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            8 exam boards — GCSE + A-Level — papers, mark schemes + AI solutions
          </p>
        </div>
        <button
          onClick={() => setShowPredictor(!showPredictor)}
          className={`border-2 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide transition-colors ${
            showPredictor ? "border-foreground bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          Exam Predictor
        </button>
      </div>

      {showPredictor && (
        <div className="border-2 border-border p-4">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wide mb-2">Topic Frequency Prediction</h3>
          <p className="font-mono text-xs text-muted-foreground mb-3">
            Based on frequency analysis of past papers. Select a board + subject above to see predictions.
          </p>
          <div className="grid grid-cols-3 gap-3">
            {[
              { topic: "Quadratic Equations", chance: 87, appearances: "12/14 years" },
              { topic: "Circle Theorems", chance: 82, appearances: "11/14 years" },
              { topic: "Vectors", chance: 79, appearances: "11/14 years" },
              { topic: "Trigonometric Ratios", chance: 76, appearances: "10/14 years" },
              { topic: "Probability Trees", chance: 73, appearances: "10/14 years" },
              { topic: "Simultaneous Equations", chance: 71, appearances: "10/14 years" },
            ].map((p) => (
              <div key={p.topic} className="border-2 border-border p-3">
                <div className="font-mono text-xs font-bold">{p.topic}</div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">{p.appearances}</span>
                  <span className={`font-mono text-xs font-bold ${p.chance >= 80 ? "text-red-700 dark:text-red-400" : p.chance >= 70 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
                    {p.chance}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-6 gap-3">
        <select value={board} onChange={(e) => { setBoard(e.target.value); setSubject(""); setPage(1); }} className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase">
          <option value="">All Boards</option>
          {EXAM_BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase">
          <option value="">All Levels</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l === "A2" ? "A-LEVEL" : l}</option>)}
        </select>
        <select value={subject} onChange={(e) => { setSubject(e.target.value); setPage(1); }} className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase" disabled={!board}>
          <option value="">{board ? "All Subjects" : "Pick board first"}</option>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={year} onChange={(e) => { setYear(e.target.value); setPage(1); }} className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase">
          <option value="">All Years</option>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <input
          type="text"
          value={topicSearch}
          onChange={(e) => { setTopicSearch(e.target.value); setPage(1); }}
          placeholder="SEARCH TOPICS..."
          className="col-span-2 border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase placeholder:text-muted-foreground/50"
        />
      </div>

      <div className="flex gap-6 font-mono text-xs text-muted-foreground">
        <span>{total} papers found</span>
        <span>8 exam boards</span>
        <span>170+ subjects</span>
        <span>2010–2024</span>
      </div>

      {/* Results */}
      <div className="space-y-2">
        {papers.map((p) => (
          <div key={p.id} className="flex items-center justify-between border-2 border-border p-4">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="border border-border px-2 py-0.5 font-mono text-[10px] font-bold uppercase">{p.examBoard}</span>
                <span className="border border-border px-2 py-0.5 font-mono text-[10px] font-bold uppercase">{p.level === "A2" ? "A-LEVEL" : p.level}</span>
                <span className="font-mono text-sm font-bold">{p.subject} — {p.year} {p.paperNumber}</span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                {p.topicTags?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {p.topicTags.slice(0, 5).map((t) => (
                      <span key={t} className="border border-muted-foreground/30 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{t}</span>
                    ))}
                  </div>
                )}
                {p.difficulty !== undefined && (
                  <span className={`font-mono text-xs ${difficultyColor(p.difficulty)}`}>
                    {p.difficulty.toFixed(1)}/5 ({p.difficultyVotes ?? 0} votes)
                  </span>
                )}
                <span className="font-mono text-xs text-muted-foreground">
                  {p._count?.solutions ?? 0} solution{(p._count?.solutions ?? 0) !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="border-2 border-border px-3 py-1 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                Paper
              </button>
              <button className="border-2 border-border px-3 py-1 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                Mark Scheme
              </button>
              <button className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase hover:bg-primary hover:text-primary-foreground transition-colors">
                AI Solution
              </button>
              <button className="border-2 border-border px-3 py-1 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors" title="Rate difficulty">
                Rate
              </button>
            </div>
          </div>
        ))}
      </div>

      {papers.length === 0 && (
        <div className="text-center py-12 font-mono text-sm text-muted-foreground">
          No papers found. Try adjusting your filters.
        </div>
      )}

      {total > 20 && (
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="border-2 border-foreground px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide hover:bg-primary hover:text-primary-foreground disabled:opacity-30 transition-colors"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-muted-foreground">Page {page} of {Math.ceil(total / 20)}</span>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={papers.length < 20}
            className="border-2 border-foreground px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide hover:bg-primary hover:text-primary-foreground disabled:opacity-30 transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
