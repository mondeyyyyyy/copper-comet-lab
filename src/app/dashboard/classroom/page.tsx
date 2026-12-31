"use client";

import { useState } from "react";

type Assignment = {
  id: string;
  className: string;
  title: string;
  type: string;
  dueDate: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NEEDS_REVIEW" | "SKIPPED";
  handoffPlatform?: string;
};

const mockAssignments: Assignment[] = [
  { id: "1", className: "English Literature", title: "Of Mice and Men — Chapter 5 Analysis", type: "ESSAY", dueDate: "2027-01-03", status: "COMPLETED" },
  { id: "2", className: "Maths", title: "Quadratic Equations Worksheet", type: "WORKSHEET", dueDate: "2027-01-04", status: "IN_PROGRESS", handoffPlatform: "Sparx Maths" },
  { id: "3", className: "Science — Biology", title: "Cell Division Diagram + Questions", type: "MIXED", dueDate: "2027-01-05", status: "NEEDS_REVIEW" },
  { id: "4", className: "Design Technology", title: "Mood Board — Sustainable Materials", type: "CREATIVE", dueDate: "2027-01-06", status: "PENDING" },
  { id: "5", className: "History", title: "Treaty of Versailles — Source Analysis", type: "ESSAY", dueDate: "2027-01-02", status: "COMPLETED" },
];

const statusStyles: Record<string, string> = {
  PENDING: "border-muted-foreground text-muted-foreground",
  IN_PROGRESS: "border-foreground text-foreground",
  COMPLETED: "border-green-800 text-green-800 dark:border-green-500 dark:text-green-500",
  NEEDS_REVIEW: "border-amber-700 text-amber-700 dark:border-amber-400 dark:text-amber-400",
  SKIPPED: "border-muted-foreground/50 text-muted-foreground/50",
};

export default function ClassroomPage() {
  const [enabled, setEnabled] = useState(true);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [spagLevel, setSpagLevel] = useState("MATCH");

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-mono text-lg font-bold uppercase tracking-wide">Classroom Engine</h1>
          <p className="font-mono text-xs text-muted-foreground">Google Classroom automation</p>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setEnabled(!enabled)}
            className={`border-2 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide transition-colors ${
              enabled
                ? "border-foreground bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {enabled ? "ENABLED" : "DISABLED"}
          </button>
        </div>
      </div>

      {/* Connection status */}
      <div className="mt-6 border-2 border-border p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 bg-green-800 dark:bg-green-500" />
            <span className="font-mono text-xs font-bold uppercase">Connected</span>
            <span className="font-mono text-xs text-muted-foreground">student@school.org</span>
          </div>
          <button className="font-mono text-xs text-muted-foreground underline hover:text-foreground">
            Disconnect
          </button>
        </div>
        <div className="mt-3 flex gap-4 font-mono text-xs text-muted-foreground">
          <span>5 classes</span>
          <span>12 pending assignments</span>
          <span>Last scan: 3 min ago</span>
        </div>
      </div>

      {/* Quick settings */}
      <div className="mt-4 grid grid-cols-3 gap-4">
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">Auto-Submit</div>
          <button
            onClick={() => setAutoSubmit(!autoSubmit)}
            className="mt-2 font-mono text-sm font-bold"
          >
            {autoSubmit ? "ON" : "OFF — REVIEW FIRST"}
          </button>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {autoSubmit ? "Submits without asking" : "You review before submitting"}
          </p>
        </div>
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">SPaG Level</div>
          <select
            value={spagLevel}
            onChange={(e) => setSpagLevel(e.target.value)}
            className="mt-2 w-full border-2 border-border bg-background px-2 py-1 font-mono text-sm font-bold"
          >
            <option value="MATCH">MATCH YOUR STYLE</option>
            <option value="LOW">LOW — MORE MISTAKES</option>
            <option value="MEDIUM">MEDIUM — SOME MISTAKES</option>
            <option value="HIGH">HIGH — NEAR PERFECT</option>
          </select>
        </div>
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">Platform Handoff</div>
          <div className="mt-2 font-mono text-sm font-bold">AUTO</div>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            Maths/science auto-routed to platform engine
          </p>
        </div>
      </div>

      {/* Assignments */}
      <h2 className="mt-8 font-mono text-sm font-bold uppercase tracking-wide">Assignments</h2>
      <div className="mt-3 space-y-2">
        {mockAssignments.map((a) => (
          <div key={a.id} className="flex items-center justify-between border-2 border-border p-4">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-bold">{a.title}</span>
                {a.handoffPlatform && (
                  <span className="border border-muted-foreground/50 px-2 py-0.5 font-mono text-[10px] uppercase">
                    → {a.handoffPlatform}
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center gap-3 font-mono text-xs text-muted-foreground">
                <span>{a.className}</span>
                <span>{a.type}</span>
                <span>Due {a.dueDate}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${statusStyles[a.status]}`}>
                {a.status.replace("_", " ")}
              </span>
              {a.status === "NEEDS_REVIEW" && (
                <button className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase hover:bg-primary hover:text-primary-foreground transition-colors">
                  Review
                </button>
              )}
              {a.status === "PENDING" && (
                <button className="border-2 border-border px-3 py-1 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                  Skip
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Style samples */}
      <h2 className="mt-8 font-mono text-sm font-bold uppercase tracking-wide">Writing Style Samples</h2>
      <p className="mt-1 font-mono text-xs text-muted-foreground">
        The engine learns from your past work. Samples are categorised by subject.
      </p>
      <div className="mt-3 grid grid-cols-4 gap-3">
        {["English", "History", "Science", "Geography"].map((subject) => (
          <div key={subject} className="border-2 border-border p-3">
            <div className="font-mono text-xs font-bold uppercase">{subject}</div>
            <div className="mt-1 font-mono text-xs text-muted-foreground">
              {Math.floor(Math.random() * 8) + 2} samples
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
