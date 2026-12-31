"use client";

import { useState } from "react";
import { getUrgency, urgencyStyles, urgencyLabels } from "@/lib/due-urgency";

type Assignment = {
  id: string;
  className: string;
  courseId: string;
  title: string;
  type: string;
  dueDate: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "NEEDS_REVIEW" | "SKIPPED";
  handoffPlatform?: string;
  confidence?: number;
  detectedSubject?: string;
  attachmentTypes?: string[];
  latePolicy?: string;
  draft?: { content: string; original: string };
};

type ClassToggle = {
  courseId: string;
  courseName: string;
  enabled: boolean;
};

const mockAssignments: Assignment[] = [
  { id: "1", className: "English Literature", courseId: "eng-lit", title: "Of Mice and Men — Chapter 5 Analysis", type: "ESSAY", dueDate: "2027-01-03", status: "NEEDS_REVIEW", confidence: 0.92, detectedSubject: "ENGLISH_LIT", draft: { content: "In chapter 5, Steinbeck uses the death of Curley's wife to...", original: "Write a detailed analysis of Chapter 5, focusing on Steinbeck's use of language and symbolism." } },
  { id: "2", className: "Maths", courseId: "maths", title: "Quadratic Equations Worksheet", type: "WORKSHEET", dueDate: "2027-01-04", status: "IN_PROGRESS", handoffPlatform: "Sparx Maths", confidence: 0.98, detectedSubject: "MATHS" },
  { id: "3", className: "Science — Biology", courseId: "bio", title: "Cell Division Diagram + Questions", type: "MIXED", dueDate: new Date(Date.now() + 3600000).toISOString(), status: "PENDING", confidence: 0.85, detectedSubject: "BIOLOGY", attachmentTypes: ["PDF", "IMAGE"] },
  { id: "4", className: "Design Technology", courseId: "dt", title: "Mood Board — Sustainable Materials", type: "CREATIVE", dueDate: "2027-01-06", status: "PENDING", detectedSubject: "DT", attachmentTypes: ["SLIDES"] },
  { id: "5", className: "History", courseId: "hist", title: "Treaty of Versailles — Source Analysis", type: "ESSAY", dueDate: new Date(Date.now() - 86400000).toISOString(), status: "COMPLETED", confidence: 0.88, detectedSubject: "HISTORY", latePolicy: "REVIEW" },
];

const mockClassToggles: ClassToggle[] = [
  { courseId: "eng-lit", courseName: "English Literature", enabled: true },
  { courseId: "maths", courseName: "Maths", enabled: true },
  { courseId: "bio", courseName: "Science — Biology", enabled: true },
  { courseId: "dt", courseName: "Design Technology", enabled: false },
  { courseId: "hist", courseName: "History", enabled: true },
];

const statusStyles: Record<string, string> = {
  PENDING: "border-muted-foreground text-muted-foreground",
  IN_PROGRESS: "border-foreground text-foreground",
  COMPLETED: "border-green-800 text-green-800 dark:border-green-500 dark:text-green-500",
  NEEDS_REVIEW: "border-amber-700 text-amber-700 dark:border-amber-400 dark:text-amber-400",
  SKIPPED: "border-muted-foreground/50 text-muted-foreground/50",
};

const attachmentIcons: Record<string, string> = {
  PDF: "PDF", DOCX: "DOC", SLIDES: "PPT", SHEET: "XLS", IMAGE: "IMG", VIDEO: "VID", AUDIO: "AUD", OTHER: "FILE",
};

export default function ClassroomPage() {
  const [enabled, setEnabled] = useState(true);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [spagLevel, setSpagLevel] = useState("MATCH");
  const [latePolicy, setLatePolicy] = useState("REVIEW");
  const [classToggles, setClassToggles] = useState(mockClassToggles);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [showClassSettings, setShowClassSettings] = useState(false);

  const toggleClass = (courseId: string) => {
    setClassToggles((prev) =>
      prev.map((c) => (c.courseId === courseId ? { ...c, enabled: !c.enabled } : c))
    );
  };

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-mono text-lg font-bold uppercase tracking-wide">Classroom</h1>
          <p className="font-mono text-xs text-muted-foreground">your google classroom on autopilot</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowClassSettings(!showClassSettings)}
            className="border-2 border-border px-3 py-2 font-mono text-xs font-bold uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
          >
            Classes
          </button>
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
          <span>{classToggles.filter((c) => c.enabled).length}/{classToggles.length} classes active</span>
          <span>{mockAssignments.filter((a) => a.status === "PENDING").length} pending</span>
          <span>Last scan: 3 min ago</span>
        </div>
      </div>

      {/* Per-class toggles */}
      {showClassSettings && (
        <div className="mt-4 border-2 border-border p-4">
          <h3 className="font-mono text-xs font-bold uppercase tracking-wide mb-3">pick which classes to automate</h3>
          <div className="space-y-2">
            {classToggles.map((c) => (
              <div key={c.courseId} className="flex items-center justify-between py-1">
                <span className="font-mono text-sm">{c.courseName}</span>
                <button
                  onClick={() => toggleClass(c.courseId)}
                  className={`border-2 px-3 py-1 font-mono text-xs font-bold uppercase transition-colors ${
                    c.enabled
                      ? "border-foreground bg-primary text-primary-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {c.enabled ? "ON" : "OFF"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick settings */}
      <div className="mt-4 grid grid-cols-4 gap-4">
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">auto-submit</div>
          <button onClick={() => setAutoSubmit(!autoSubmit)} className="mt-2 font-mono text-sm font-bold">
            {autoSubmit ? "ON" : "OFF — REVIEW FIRST"}
          </button>
        </div>
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">spag level</div>
          <select
            value={spagLevel}
            onChange={(e) => setSpagLevel(e.target.value)}
            className="mt-2 w-full border-2 border-border bg-background px-2 py-1 font-mono text-xs font-bold"
          >
            <option value="MATCH">MATCH STYLE</option>
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
          </select>
        </div>
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">platform handoff</div>
          <div className="mt-2 font-mono text-sm font-bold">AUTO</div>
        </div>
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">late work</div>
          <select
            value={latePolicy}
            onChange={(e) => setLatePolicy(e.target.value)}
            className="mt-2 w-full border-2 border-border bg-background px-2 py-1 font-mono text-xs font-bold"
          >
            <option value="REVIEW">COMPLETE — REVIEW</option>
            <option value="SKIP">SKIP OVERDUE</option>
            <option value="AUTO">COMPLETE + SUBMIT</option>
          </select>
        </div>
      </div>

      {/* Assignments */}
      <h2 className="mt-8 font-mono text-sm font-bold uppercase tracking-wide">assignments</h2>
      <div className="mt-3 space-y-2">
        {mockAssignments.map((a) => {
          const urgency = getUrgency(a.dueDate);
          const isReviewing = reviewing === a.id;

          return (
            <div key={a.id}>
              <div className={`flex items-center justify-between border-2 p-4 ${urgency === "OVERDUE" ? "border-red-700/50 dark:border-red-500/50" : "border-border"}`}>
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold">{a.title}</span>
                    {a.handoffPlatform && (
                      <span className="border border-muted-foreground/50 px-2 py-0.5 font-mono text-[10px] uppercase">
                        → {a.handoffPlatform}
                      </span>
                    )}
                    {a.attachmentTypes?.map((t) => (
                      <span key={t} className="border border-border px-1.5 py-0.5 font-mono text-[9px] uppercase text-muted-foreground">
                        {attachmentIcons[t] ?? t}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1 flex items-center gap-3 font-mono text-xs text-muted-foreground">
                    <span>{a.className}</span>
                    <span>{a.type}</span>
                    <span className={urgencyStyles[urgency]}>{urgencyLabels[urgency]}</span>
                    {a.confidence !== undefined && (
                      <span className={a.confidence >= 0.9 ? "text-green-700 dark:text-green-500" : a.confidence >= 0.7 ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400"}>
                        {Math.round(a.confidence * 100)}% conf
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${statusStyles[a.status]}`}>
                    {a.status.replace("_", " ")}
                  </span>
                  {a.status === "NEEDS_REVIEW" && (
                    <button
                      onClick={() => setReviewing(isReviewing ? null : a.id)}
                      className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase hover:bg-primary hover:text-primary-foreground transition-colors"
                    >
                      {isReviewing ? "Close" : "Review"}
                    </button>
                  )}
                  {a.status === "PENDING" && (
                    <button className="border-2 border-border px-3 py-1 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                      Skip
                    </button>
                  )}
                </div>
              </div>

              {/* Side-by-side review panel */}
              {isReviewing && a.draft && (
                <div className="border-2 border-t-0 border-border p-4">
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wide mb-3">review — side by side</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase text-muted-foreground mb-2">Original Task</div>
                      <div className="border-2 border-border p-3 font-mono text-xs leading-relaxed bg-muted/30">
                        {a.draft.original}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase text-muted-foreground mb-2">Completed Draft</div>
                      <div className="border-2 border-border p-3 font-mono text-xs leading-relaxed">
                        {a.draft.content}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-3">
                    <button className="border-2 border-foreground bg-primary px-4 py-2 font-mono text-xs font-bold uppercase text-primary-foreground hover:opacity-90 transition-colors">
                      Approve + Submit
                    </button>
                    <button className="border-2 border-border px-4 py-2 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                      Edit
                    </button>
                    <button className="border-2 border-border px-4 py-2 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-red-700 hover:text-red-700 transition-colors">
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Style samples — categorised */}
      <h2 className="mt-8 font-mono text-sm font-bold uppercase tracking-wide">your writing style</h2>
      <p className="mt-1 font-mono text-xs text-muted-foreground">
        sorted by subject automatically. the engine matches how you write for each class.
      </p>
      <div className="mt-3 grid grid-cols-4 gap-3">
        {["English", "History", "Science", "Geography", "RE", "DT", "French", "Business"].map((subject) => (
          <div key={subject} className="border-2 border-border p-3">
            <div className="font-mono text-xs font-bold uppercase">{subject}</div>
            <div className="mt-1 font-mono text-xs text-muted-foreground">
              {Math.floor(Math.random() * 8) + 1} samples
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
