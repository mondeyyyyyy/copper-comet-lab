"use client";

import { useEffect, useState } from "react";

interface WeeklyReport {
  period: { start: string; end: string };
  tasksCompleted: number;
  tasksFailed: number;
  hoursSaved: number;
  avgAccuracy: number | null;
  platformBreakdown: { platform: string; completed: number; failed: number }[];
  topPlatform: string | null;
}

export default function ReportPage() {
  const [report, setReport] = useState<WeeklyReport | null>(null);

  useEffect(() => {
    fetch("/api/user/report").then((r) => r.json()).then(setReport);
  }, []);

  if (!report) return <div className="font-mono text-sm text-muted-foreground">Loading report...</div>;

  const totalTasks = report.tasksCompleted + report.tasksFailed;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Weekly Report</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          {new Date(report.period.start).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} —{" "}
          {new Date(report.period.end).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Tasks Completed" value={String(report.tasksCompleted)} />
        <StatCard label="Tasks Failed" value={String(report.tasksFailed)} danger={report.tasksFailed > 0} />
        <StatCard label="Hours Saved" value={`${report.hoursSaved}h`} />
        <StatCard label="Avg Accuracy" value={report.avgAccuracy ? `${report.avgAccuracy}%` : "N/A"} />
      </div>

      <div className="border-2 border-foreground p-6">
        <h3 className="mb-1 font-mono text-xs font-bold uppercase tracking-wide">Value This Week</h3>
        <p className="font-mono text-sm text-muted-foreground">
          Contrail saved you <span className="font-bold text-foreground">{report.hoursSaved} hours</span> across{" "}
          <span className="font-bold text-foreground">{report.tasksCompleted} tasks</span>.
          {report.hoursSaved > 0 && (
            <> That&apos;s worth about <span className="font-bold text-foreground">£{(report.hoursSaved * 12).toFixed(0)}</span> at minimum wage.</>
          )}
        </p>
      </div>

      {report.platformBreakdown.length > 0 && (
        <div className="border-2 border-border p-6">
          <h3 className="mb-4 font-mono text-xs font-bold uppercase tracking-wide">Platform Breakdown</h3>
          <div className="space-y-3">
            {report.platformBreakdown.map((p) => {
              const total = p.completed + p.failed;
              const pct = total > 0 ? (p.completed / total) * 100 : 0;
              return (
                <div key={p.platform}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-sm font-bold">{p.platform}</span>
                    <span className="font-mono text-xs text-muted-foreground">{p.completed}/{total}</span>
                  </div>
                  <div className="h-2 border border-foreground">
                    <div className="h-full bg-foreground transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {report.topPlatform && (
            <p className="mt-4 font-mono text-xs text-muted-foreground">
              Most active: <span className="font-bold text-foreground">{report.topPlatform}</span>
            </p>
          )}
        </div>
      )}

      {totalTasks === 0 && (
        <div className="border-2 border-border p-8 text-center">
          <p className="font-mono text-sm text-muted-foreground">No tasks this week. Set up a schedule to automate your homework.</p>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="border-2 border-border p-4">
      <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 font-mono text-2xl font-bold ${danger ? "text-destructive" : ""}`}>{value}</p>
    </div>
  );
}
