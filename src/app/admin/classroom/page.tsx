"use client";

import { useEffect, useState } from "react";

interface Draft {
  id: string;
  assignmentTitle: string;
  courseName: string;
  dueDate: string | null;
  userId: string;
  approved: boolean;
  submittedAt: string | null;
  createdAt: string;
  contentPreview: string;
}

interface Stats {
  total: number;
  approved: number;
  submitted: number;
  pending: number;
}

export default function AdminClassroomPage() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/classroom")
      .then((r) => r.json())
      .then((data) => {
        setDrafts(data.drafts ?? []);
        setStats(data.stats ?? null);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 font-mono text-sm">LOADING...</div>;

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="font-black text-sm uppercase tracking-[3px] mb-6 border-b-2 border-current pb-2">
        CLASSROOM DRAFTS
      </h1>

      {stats && (
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[
            { label: "TOTAL", value: stats.total },
            { label: "APPROVED", value: stats.approved },
            { label: "SUBMITTED", value: stats.submitted },
            { label: "PENDING", value: stats.pending },
          ].map((s) => (
            <div key={s.label} className="border-2 border-current p-4">
              <div className="font-mono text-2xl font-bold">{s.value}</div>
              <div className="text-[10px] uppercase tracking-[2px] opacity-60 mt-1">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        {drafts.map((d) => (
          <div key={d.id} className="border-2 border-current">
            <div className="flex items-center justify-between p-3 border-b border-current/20">
              <div>
                <span className="font-black text-xs uppercase tracking-[2px]">{d.courseName}</span>
                <span className="mx-2 opacity-30">|</span>
                <span className="font-mono text-xs">{d.assignmentTitle}</span>
              </div>
              <div className="flex gap-2">
                {d.approved && (
                  <span className="text-[10px] uppercase tracking-[1px] border px-2 py-0.5 border-green-600 text-green-600">
                    APPROVED
                  </span>
                )}
                {d.submittedAt && (
                  <span className="text-[10px] uppercase tracking-[1px] border px-2 py-0.5 border-blue-600 text-blue-600">
                    SUBMITTED
                  </span>
                )}
                {!d.approved && !d.submittedAt && (
                  <span className="text-[10px] uppercase tracking-[1px] border px-2 py-0.5 border-yellow-600 text-yellow-600">
                    PENDING
                  </span>
                )}
              </div>
            </div>
            <div className="p-3 font-mono text-xs opacity-70 leading-relaxed">
              {d.contentPreview}
            </div>
            <div className="p-3 pt-0 flex gap-4 text-[10px] uppercase tracking-[1px] opacity-40">
              <span>USER: {d.userId.slice(0, 8)}...</span>
              {d.dueDate && <span>DUE: {new Date(d.dueDate).toLocaleDateString("en-GB")}</span>}
              <span>CREATED: {new Date(d.createdAt).toLocaleDateString("en-GB")}</span>
            </div>
          </div>
        ))}
        {drafts.length === 0 && (
          <div className="font-mono text-sm opacity-50 p-4 border-2 border-dashed border-current">
            no classroom drafts yet
          </div>
        )}
      </div>
    </div>
  );
}
