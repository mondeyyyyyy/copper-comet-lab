"use client";

import { useEffect, useState } from "react";

interface SubjectProgress {
  subject: string;
  platform: string;
  completed: number;
  total: number;
}

export default function ProgressPage() {
  const [data, setData] = useState<SubjectProgress[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/user/progress")
      .then((r) => r.json())
      .then((d) => {
        setData(d.subjects ?? []);
        setLoading(false);
      });
  }, []);

  if (loading) return <div className="p-6 font-mono text-sm text-muted-foreground">loading...</div>;

  return (
    <div className="max-w-3xl">
      <h1 className="mb-1 font-mono text-2xl font-bold uppercase tracking-tight">progress</h1>
      <p className="mb-8 font-mono text-xs text-muted-foreground">how your stuff is going across subjects</p>

      {data.length === 0 ? (
        <div className="border-2 border-border p-8 text-center">
          <p className="font-mono text-sm text-muted-foreground">no jobs yet. once you start running stuff it shows up here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((s, i) => {
            const pct = s.total > 0 ? Math.round((s.completed / s.total) * 100) : 0;
            return (
              <div key={i} className="border-2 border-foreground p-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <div>
                    <span className="font-mono text-sm font-bold uppercase">{s.subject}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{s.platform}</span>
                  </div>
                  <span className="font-mono text-xs font-bold">{s.completed}/{s.total}</span>
                </div>
                <div className="h-2 w-full bg-border">
                  <div
                    className="h-full bg-foreground transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1 text-right font-mono text-[10px] text-muted-foreground">{pct}%</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
