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
  _count: { solutions: number };
}

const EXAM_BOARDS = ["AQA", "Edexcel", "OCR", "WJEC", "Eduqas", "CCEA"];
const LEVELS = ["GCSE", "AS", "A2"];

export default function PapersPage() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [board, setBoard] = useState("");
  const [level, setLevel] = useState("");
  const [subject, setSubject] = useState("");
  const [year, setYear] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (board) params.set("examBoard", board);
    if (level) params.set("level", level);
    if (subject) params.set("subject", subject);
    if (year) params.set("year", year);
    params.set("page", String(page));

    fetch(`/api/papers?${params}`).then((r) => r.json()).then((data) => {
      setPapers(data.papers);
      setTotal(data.total);
    });
  }, [board, level, subject, year, page]);

  const selectClass = "flex h-10 border-2 border-foreground bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Past Papers & Marking Schemes</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">GCSE and A-level papers with AI-solved answers, marking schemes, and full working</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className={selectClass}>
          <option value="">All Levels</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l === "A2" ? "A-Level" : l}</option>)}
        </select>
        <select value={board} onChange={(e) => { setBoard(e.target.value); setPage(1); }} className={selectClass}>
          <option value="">All Boards</option>
          {EXAM_BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <input
          type="text"
          placeholder="Search subject..."
          value={subject}
          onChange={(e) => { setSubject(e.target.value); setPage(1); }}
          className={selectClass + " w-40"}
        />
        <input
          type="number"
          placeholder="Year"
          value={year}
          onChange={(e) => { setYear(e.target.value); setPage(1); }}
          className={selectClass + " w-24"}
        />
        <span className="self-center font-mono text-xs text-muted-foreground">{total} papers found</span>
      </div>

      <div className="space-y-2">
        {papers.map((p) => (
          <a
            key={p.id}
            href={`/dashboard/papers/${p.id}`}
            className="flex items-center justify-between border-2 border-border p-4 transition hover:bg-foreground/5"
          >
            <div>
              <p className="font-mono text-sm font-bold">
                <span className="mr-2 border border-foreground px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase">
                  {p.level === "A2" ? "A-Level" : p.level}
                </span>
                {p.examBoard} {p.subject} — {p.year} Paper {p.paperNumber}
              </p>
              {p.topicTags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.topicTags.slice(0, 5).map((t) => (
                    <span key={t} className="border border-muted-foreground/30 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{t}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="text-right">
              <span className="font-mono text-xs text-muted-foreground">
                {p._count.solutions} solution{p._count.solutions !== 1 ? "s" : ""}
              </span>
            </div>
          </a>
        ))}
      </div>

      {total > 20 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="border-2 border-foreground px-3 py-1 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background disabled:opacity-30"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-muted-foreground">Page {page}</span>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={papers.length < 20}
            className="border-2 border-foreground px-3 py-1 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background disabled:opacity-30"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
