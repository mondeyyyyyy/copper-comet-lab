"use client";

import { useState, useEffect } from "react";
import { PLATFORMS } from "@/lib/platforms";

interface Job {
  id: string;
  platform: string;
  task: string;
  status: string;
  rush: boolean;
  progress: { percent?: number; message?: string } | null;
  hoursSaved: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  account: { platform: string; nickname: string | null };
}

const statusStyle: Record<string, string> = {
  QUEUED: "border-muted-foreground text-muted-foreground",
  RUNNING: "border-blue-800 text-blue-800",
  PAUSED: "border-yellow-800 text-yellow-800",
  COMPLETED: "border-green-800 text-green-800",
  FAILED: "border-red-800 text-red-800",
  CANCELLED: "border-muted-foreground text-muted-foreground",
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function fetchJobs() {
    const params = new URLSearchParams();
    if (filter) params.set("status", filter);
    const res = await fetch(`/api/jobs?${params}`);
    if (res.ok) setJobs(await res.json());
    setLoading(false);
  }

  async function cancelJob(id: string) {
    await fetch(`/api/jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    });
    fetchJobs();
  }

  if (loading) {
    return <div className="font-mono text-sm text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Jobs</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          Track your homework automation jobs
        </p>
      </div>

      <div className="flex gap-1">
        {["", "QUEUED", "RUNNING", "COMPLETED", "FAILED"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`border-2 px-3 py-1.5 font-mono text-xs uppercase tracking-wide transition-colors ${
              filter === s
                ? "border-foreground bg-foreground text-background"
                : "border-transparent text-muted-foreground hover:border-foreground hover:text-foreground"
            }`}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      {jobs.length === 0 ? (
        <div className="border-2 border-dashed border-foreground/30 p-8 text-center">
          <h3 className="font-mono text-sm font-bold uppercase tracking-wide">no jobs yet</h3>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            connect an account first, then run a job from there
          </p>
          <a
            href="/dashboard/accounts"
            className="mt-4 inline-block border-2 border-foreground bg-foreground px-4 py-2 font-mono text-xs font-bold uppercase text-background transition-colors hover:bg-transparent hover:text-foreground"
          >
            GO TO ACCOUNTS
          </a>
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => {
            const platformInfo = PLATFORMS.find((p) => p.key === job.platform);
            const platformLabel = platformInfo?.label ?? job.platform;
            const style = statusStyle[job.status] ?? "border-muted-foreground text-muted-foreground";
            return (
              <div
                key={job.id}
                className="flex items-center justify-between border-2 border-border p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold uppercase">{platformLabel}</span>
                    {job.rush && (
                      <span className="border border-orange-800 px-1.5 py-0.5 font-mono text-xs text-orange-800">
                        RUSH
                      </span>
                    )}
                    <span className={`border px-2 py-0.5 font-mono text-xs font-bold ${style}`}>
                      {job.status}
                    </span>
                  </div>
                  {job.progress?.message && (
                    <p className="font-mono text-xs text-muted-foreground">
                      {job.progress.message}
                    </p>
                  )}
                  {job.progress?.percent !== undefined && (
                    <div className="h-1.5 w-48 border border-foreground">
                      <div
                        className="h-full bg-foreground transition-all"
                        style={{ width: `${job.progress.percent}%` }}
                      />
                    </div>
                  )}
                  <p className="font-mono text-xs text-muted-foreground">
                    {new Date(job.createdAt).toLocaleString("en-GB")}
                    {job.hoursSaved > 0 && ` / ${job.hoursSaved}h saved`}
                  </p>
                </div>

                <div className="flex gap-2">
                  {(job.status === "QUEUED" || job.status === "RUNNING") && (
                    <button
                      onClick={() => cancelJob(job.id)}
                      className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
