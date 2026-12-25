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
    <div className="p-6">
      <h1 className="mb-6 text-2xl font-bold">Activity Log</h1>

      {logs.length === 0 ? (
        <p className="text-zinc-500">No activity yet.</p>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <div key={log.id} className="flex items-start justify-between rounded-lg border border-white/5 bg-zinc-900/50 px-4 py-3">
              <div>
                <p className="text-sm font-medium">{formatAction(log.action)}</p>
                {log.details && (
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {Object.entries(log.details)
                      .filter(([k]) => k !== "jobId")
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <span className="whitespace-nowrap text-xs text-zinc-600">
                {new Date(log.createdAt).toLocaleString()}
              </span>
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
