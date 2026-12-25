"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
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

const statusColors: Record<string, string> = {
  QUEUED: "bg-gray-500/10 text-gray-500",
  RUNNING: "bg-blue-500/10 text-blue-500",
  PAUSED: "bg-yellow-500/10 text-yellow-500",
  COMPLETED: "bg-green-500/10 text-green-500",
  FAILED: "bg-red-500/10 text-red-500",
  CANCELLED: "bg-gray-500/10 text-gray-400",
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
    return <div className="text-sm text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jobs</h1>
          <p className="text-sm text-muted-foreground">
            Track your homework automation jobs
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        {["", "QUEUED", "RUNNING", "COMPLETED", "FAILED"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
              filter === s
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      {jobs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground">No jobs yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Start a job from your connected accounts
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => {
            const platformLabel =
              PLATFORMS.find((p) => p.key === job.platform)?.label ??
              job.platform;
            return (
              <div
                key={job.id}
                className="flex items-center justify-between rounded-lg border border-border bg-card p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{platformLabel}</span>
                    {job.rush && (
                      <span className="rounded bg-orange-500/10 px-1.5 py-0.5 text-xs text-orange-500">
                        RUSH
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        statusColors[job.status] ?? ""
                      }`}
                    >
                      {job.status}
                    </span>
                  </div>
                  {job.progress?.message && (
                    <p className="text-sm text-muted-foreground">
                      {job.progress.message}
                    </p>
                  )}
                  {job.progress?.percent !== undefined && (
                    <div className="h-1.5 w-48 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${job.progress.percent}%` }}
                      />
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {new Date(job.createdAt).toLocaleString("en-GB")}
                    {job.hoursSaved > 0 && ` · ${job.hoursSaved}h saved`}
                  </p>
                </div>

                <div className="flex gap-2">
                  {(job.status === "QUEUED" || job.status === "RUNNING") && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => cancelJob(job.id)}
                    >
                      Cancel
                    </Button>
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
