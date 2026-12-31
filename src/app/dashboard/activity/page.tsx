"use client";

import { useEffect, useState } from "react";

interface Log {
  id: string;
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export default function ActivityPage() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  useEffect(() => {
    fetch(`/api/activity?page=${page}`)
      .then((r) => r.json())
      .then((data) => {
        setLogs(data.logs);
        setPages(data.pages);
      });
  }, [page]);

  return (
    <div className="space-y-6">
      <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Activity Log</h1>

      {logs.length === 0 ? (
        <p className="font-mono text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <div key={log.id} className="flex items-start justify-between border-2 border-border px-4 py-3">
              <div>
                <p className="font-mono text-sm font-bold">{formatAction(log.action)}</p>
                {log.details && (
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    {Object.entries(log.details)
                      .filter(([k]) => k !== "jobId")
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" / ")}
                  </p>
                )}
              </div>
              <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                {new Date(log.createdAt).toLocaleString()}
              </span>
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

function formatAction(action: string): string {
  const map: Record<string, string> = {
    "job:completed": "Job completed",
    "job:failed": "Job failed",
    "job:started": "Job started",
    "account:added": "Account connected",
    "account:removed": "Account removed",
    "schedule:created": "Schedule created",
    "code:redeemed": "Access code redeemed",
  };
  return map[action] ?? action;
}
