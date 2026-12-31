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

  const inputClass = "border-2 border-foreground bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Bookwork Check Lookup</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">Search answers the bot gave — look up any bookwork check.</p>
      </div>

      <div className="flex gap-3">
        <input
          type="text"
          placeholder="Search questions or answers..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className={inputClass + " flex-1"}
        />
        <select
          value={platform}
          onChange={(e) => { setPlatform(e.target.value); setPage(1); }}
          className={inputClass}
        >
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => (
            <option key={p.key} value={p.key}>{p.label}</option>
          ))}
        </select>
      </div>

      {answers.length === 0 ? (
        <p className="font-mono text-sm text-muted-foreground">No answers saved yet. They appear after jobs complete.</p>
      ) : (
        <div className="space-y-2">
          {answers.map((a) => (
            <div key={a.id} className="border-2 border-border p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="border border-foreground px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                  {PLATFORMS.find((p) => p.key === a.platform)?.label ?? a.platform}
                </span>
                <span className="font-mono text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="font-mono text-sm text-muted-foreground">{a.questionText}</p>
              <p className="mt-1 font-mono text-sm font-bold">{a.answer}</p>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            className="border-2 border-foreground px-3 py-1 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background disabled:opacity-30"
          >
            Prev
          </button>
          <span className="font-mono text-xs text-muted-foreground">{page} / {pages}</span>
          <button
            onClick={() => setPage(Math.min(pages, page + 1))}
            disabled={page === pages}
            className="border-2 border-foreground px-3 py-1 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background disabled:opacity-30"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
