"use client";

import { useEffect, useState } from "react";

interface Job {
  id: string;
  platform: string;
  subject: string | null;
  status: string;
  createdAt: string;
  completedAt: string | null;
  accountName: string | null;
}

export default function HistoryPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: "25" });
    if (filter !== "all") params.set("status", filter);
    fetch(`/api/jobs?${params}`)
      .then((r) => r.json())
      .then((d) => setJobs(d.jobs ?? []))
      .finally(() => setLoading(false));
  }, [page, filter]);

  const statusColor = (s: string) => {
    if (s === "COMPLETED") return "bg-green-800 dark:bg-green-500";
    if (s === "FAILED") return "bg-red-800 dark:bg-red-500";
    if (s === "RUNNING") return "bg-yellow-700 dark:bg-yellow-500";
    return "bg-muted-foreground";
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-mono text-2xl font-bold uppercase tracking-tight">history</h1>
          <p className="font-mono text-sm text-muted-foreground">every job thats ever run on your account</p>
        </div>
        <select
          value={filter}
          onChange={(e) => { setFilter(e.target.value); setPage(1); }}
          className="border-2 border-border bg-background px-3 py-1.5 font-mono text-xs uppercase"
        >
          <option value="all">all</option>
          <option value="COMPLETED">completed</option>
          <option value="FAILED">failed</option>
          <option value="RUNNING">running</option>
          <option value="QUEUED">queued</option>
        </select>
      </div>

      {loading ? (
        <div className="flex gap-1.5 py-12">
          <div className="h-2 w-8 animate-pulse bg-foreground" />
          <div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "150ms" }} />
          <div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "300ms" }} />
        </div>
      ) : jobs.length === 0 ? (
        <p className="py-12 font-mono text-sm text-muted-foreground">nothing here yet</p>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => (
            <div key={job.id} className="flex items-center justify-between border-2 border-border p-3">
              <div className="flex items-center gap-3">
                <div className={`h-2 w-2 ${statusColor(job.status)}`} />
                <div>
                  <span className="font-mono text-sm font-bold uppercase">{job.platform}</span>
                  {job.subject && <span className="ml-2 font-mono text-xs text-muted-foreground">{job.subject}</span>}
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-mono text-xs text-muted-foreground">
                  {new Date(job.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className="font-mono text-xs font-bold uppercase">{job.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 flex justify-between">
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page === 1}
          className="border-2 border-border px-4 py-1.5 font-mono text-xs uppercase disabled:opacity-30"
        >
          prev
        </button>
        <span className="font-mono text-xs text-muted-foreground">page {page}</span>
        <button
          onClick={() => setPage((p) => p + 1)}
          disabled={jobs.length < 25}
          className="border-2 border-border px-4 py-1.5 font-mono text-xs uppercase disabled:opacity-30"
        >
          next
        </button>
      </div>
    </div>
  );
}
