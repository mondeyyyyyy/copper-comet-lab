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

  return (
    <div className="p-6">
      <h1 className="mb-2 text-2xl font-bold">Past Papers & Marking Schemes</h1>
      <p className="mb-6 text-sm text-zinc-500">GCSE and A-level papers with AI-solved answers, marking schemes, and full working</p>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap gap-3">
        <select
          value={level}
          onChange={(e) => { setLevel(e.target.value); setPage(1); }}
          className="rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none"
        >
          <option value="">All Levels</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l === "A2" ? "A-Level" : l}</option>)}
        </select>
        <select
          value={board}
          onChange={(e) => { setBoard(e.target.value); setPage(1); }}
          className="rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none"
        >
          <option value="">All Boards</option>
          {EXAM_BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <input
          type="text"
          placeholder="Search subject..."
          value={subject}
          onChange={(e) => { setSubject(e.target.value); setPage(1); }}
          className="rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
        />
        <input
          type="number"
          placeholder="Year"
          value={year}
          onChange={(e) => { setYear(e.target.value); setPage(1); }}
          className="w-24 rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
        />
        <span className="self-center text-sm text-zinc-500">{total} papers found</span>
      </div>

      {/* Paper list */}
      <div className="space-y-2">
        {papers.map((p) => (
          <a
            key={p.id}
            href={`/dashboard/papers/${p.id}`}
            className="flex items-center justify-between rounded-xl border border-white/5 bg-zinc-900/50 p-4 transition hover:border-indigo-500/30"
          >
            <div>
              <p className="font-medium text-white">
                <span className="mr-2 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-400">{p.level === "A2" ? "A-Level" : p.level}</span>
                {p.examBoard} {p.subject} — {p.year} Paper {p.paperNumber}
              </p>
              {p.topicTags.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.topicTags.slice(0, 5).map((t) => (
                    <span key={t} className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">{t}</span>
                  ))}
                </div>
              )}
            </div>
            <div className="text-right">
              <span className="text-sm text-zinc-400">
                {p._count.solutions} solution{p._count.solutions !== 1 ? "s" : ""}
              </span>
            </div>
          </a>
        ))}
      </div>

      {/* Pagination */}
      {total > 20 && (
        <div className="mt-6 flex justify-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-zinc-400 disabled:opacity-30"
          >
            Previous
          </button>
          <span className="self-center text-sm text-zinc-500">Page {page}</span>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={papers.length < 20}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-zinc-400 disabled:opacity-30"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
