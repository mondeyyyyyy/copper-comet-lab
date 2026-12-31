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

  if (!report) return <div className="p-6 text-zinc-500">Loading report...</div>;

  const totalTasks = report.tasksCompleted + report.tasksFailed;

  return (
    <div className="p-6">
      <h1 className="mb-2 text-2xl font-bold">Weekly Report</h1>
      <p className="mb-6 text-sm text-zinc-500">
        {new Date(report.period.start).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} —{" "}
        {new Date(report.period.end).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
      </p>

      {/* Stats */}
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Tasks Completed" value={String(report.tasksCompleted)} accent />
        <StatCard label="Tasks Failed" value={String(report.tasksFailed)} danger={report.tasksFailed > 0} />
        <StatCard label="Hours Saved" value={`${report.hoursSaved}h`} accent />
        <StatCard label="Avg Accuracy" value={report.avgAccuracy ? `${report.avgAccuracy}%` : "N/A"} />
      </div>

      {/* Cost calculator */}
      <div className="mb-8 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-6">
        <h3 className="mb-1 text-sm font-semibold text-indigo-400">Value This Week</h3>
        <p className="text-sm text-zinc-400">
          Contrail saved you <span className="font-semibold text-white">{report.hoursSaved} hours</span> across{" "}
          <span className="font-semibold text-white">{report.tasksCompleted} tasks</span>.
          {report.hoursSaved > 0 && (
            <> That&apos;s worth about <span className="font-semibold text-indigo-400">£{(report.hoursSaved * 12).toFixed(0)}</span> at minimum wage.</>
          )}
        </p>
      </div>

      {/* Platform breakdown */}
      {report.platformBreakdown.length > 0 && (
        <div className="rounded-xl border border-white/5 bg-zinc-900/50 p-6">
          <h3 className="mb-4 text-sm font-semibold text-zinc-400">Platform Breakdown</h3>
          <div className="space-y-3">
            {report.platformBreakdown.map((p) => {
              const total = p.completed + p.failed;
              const pct = total > 0 ? (p.completed / total) * 100 : 0;
              return (
                <div key={p.platform}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-sm font-medium text-white">{p.platform}</span>
                    <span className="text-xs text-zinc-500">{p.completed}/{total}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                    <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {report.topPlatform && (
            <p className="mt-4 text-xs text-zinc-500">
              Most active platform: <span className="text-indigo-400">{report.topPlatform}</span>
            </p>
          )}
        </div>
      )}

      {totalTasks === 0 && (
        <div className="rounded-xl border border-white/5 bg-zinc-900/50 p-8 text-center">
          <p className="text-zinc-500">No tasks this week. Set up a schedule to automate your homework.</p>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, accent, danger }: { label: string; value: string; accent?: boolean; danger?: boolean }) {
  return (
    <div className="rounded-xl border border-white/5 bg-zinc-900/50 p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${danger ? "text-red-400" : accent ? "text-indigo-400" : "text-white"}`}>
        {value}
      </p>
    </div>
  );
}
