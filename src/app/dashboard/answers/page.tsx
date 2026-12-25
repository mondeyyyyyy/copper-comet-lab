"use client";

import { useEffect, useState } from "react";
import { PLATFORMS } from "@/lib/platforms";

interface Answer {
  id: string;
  platform: string;
  questionText: string;
  answer: string;
  createdAt: string;
}

export default function AnswersPage() {
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [platform, setPlatform] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams();
    if (platform) params.set("platform", platform);
    if (search) params.set("q", search);
    params.set("page", String(page));

    fetch(`/api/answers?${params}`)
      .then((r) => r.json())
      .then((data) => {
        setAnswers(data.answers);
        setPages(data.pages);
      });
  }, [platform, search, page]);

  return (
    <div className="p-6">
      <h1 className="mb-2 text-2xl font-bold">Bookwork Check Lookup</h1>
      <p className="mb-6 text-sm text-zinc-500">Search answers the bot gave — look up any bookwork check.</p>

      <div className="mb-6 flex gap-3">
        <input
          type="text"
          placeholder="Search questions or answers..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="flex-1 rounded-lg border border-white/10 bg-zinc-900 px-4 py-2 text-sm outline-none focus:border-indigo-500"
        />
        <select
          value={platform}
          onChange={(e) => { setPlatform(e.target.value); setPage(1); }}
          className="rounded-lg border border-white/10 bg-zinc-900 px-4 py-2 text-sm outline-none"
        >
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => (
            <option key={p.key} value={p.key}>{p.label}</option>
          ))}
        </select>
      </div>

      {answers.length === 0 ? (
        <p className="text-zinc-500">No answers saved yet. They appear after jobs complete.</p>
      ) : (
        <div className="space-y-3">
          {answers.map((a) => (
            <div key={a.id} className="rounded-lg border border-white/5 bg-zinc-900/50 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-400">
                  {PLATFORMS.find((p) => p.key === a.platform)?.label ?? a.platform}
                </span>
                <span className="text-xs text-zinc-600">{new Date(a.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="text-sm text-zinc-300">{a.questionText}</p>
              <p className="mt-1 text-sm font-medium text-white">{a.answer}</p>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} className="rounded px-3 py-1 text-sm text-zinc-400 hover:text-white disabled:opacity-50">
            Prev
          </button>
          <span className="text-sm text-zinc-500">{page} / {pages}</span>
          <button onClick={() => setPage(Math.min(pages, page + 1))} disabled={page === pages} className="rounded px-3 py-1 text-sm text-zinc-400 hover:text-white disabled:opacity-50">
            Next
          </button>
        </div>
      )}
    </div>
  );
}
