"use client";

import { useState } from "react";

const SUBJECTS = [
  "Maths", "English Literature", "English Language", "Biology", "Chemistry", "Physics",
  "History", "Geography", "Computer Science", "Business", "Psychology", "Sociology",
  "Economics", "French", "Spanish", "German", "Art", "Music", "RE", "PE",
];

const BOARDS = ["AQA", "Edexcel", "OCR", "WJEC", "CIE"];
const LEVELS = ["GCSE", "A-Level"];

type Mode = "select" | "quiz" | "results";

interface Question {
  id: number;
  question: string;
  marks: number;
  answer?: string;
  aiScore?: number;
  aiFeedback?: string;
}

export default function RevisionPage() {
  const [mode, setMode] = useState<Mode>("select");
  const [subject, setSubject] = useState("");
  const [board, setBoard] = useState("");
  const [level, setLevel] = useState("GCSE");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [timerRef, setTimerRef] = useState<NodeJS.Timeout | null>(null);

  const startQuiz = async () => {
    if (!subject || !board) return;
    setLoading(true);
    const res = await fetch("/api/revision/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, board, level, questionCount: 5 }),
    });
    const data = await res.json();
    setQuestions(data.questions ?? []);
    setMode("quiz");
    setTimeLeft(30 * 60);
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) { clearInterval(t); return 0; }
        return prev - 1;
      });
    }, 1000);
    setTimerRef(t);
    setLoading(false);
  };

  const submitQuiz = async () => {
    if (timerRef) clearInterval(timerRef);
    setLoading(true);
    const res = await fetch("/api/revision/mark", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, board, level, questions, answers }),
    });
    const data = await res.json();
    setQuestions(data.marked ?? questions);
    setMode("results");
    setLoading(false);
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  const totalMarks = questions.reduce((acc, q) => acc + q.marks, 0);
  const totalScored = questions.reduce((acc, q) => acc + (q.aiScore ?? 0), 0);

  if (mode === "select") {
    return (
      <div className="max-w-lg">
        <h1 className="mb-1 font-mono text-2xl font-bold uppercase tracking-tight">revision</h1>
        <p className="mb-8 font-mono text-sm text-muted-foreground">timed practice with ai marking. pick a subject and go.</p>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block font-mono text-xs uppercase text-muted-foreground">subject</label>
            <select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full border-2 border-border bg-background px-3 py-2 font-mono text-sm">
              <option value="">pick one</option>
              {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block font-mono text-xs uppercase text-muted-foreground">board</label>
              <select value={board} onChange={(e) => setBoard(e.target.value)} className="w-full border-2 border-border bg-background px-3 py-2 font-mono text-sm">
                <option value="">pick one</option>
                {BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs uppercase text-muted-foreground">level</label>
              <select value={level} onChange={(e) => setLevel(e.target.value)} className="w-full border-2 border-border bg-background px-3 py-2 font-mono text-sm">
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
          </div>
          <button
            onClick={startQuiz}
            disabled={!subject || !board || loading}
            className="w-full border-2 border-foreground py-3 font-mono text-sm font-bold uppercase hover:bg-foreground hover:text-background transition-colors disabled:opacity-30"
          >
            {loading ? "generating..." : "start"}
          </button>
        </div>
      </div>
    );
  }

  if (mode === "quiz") {
    return (
      <div className="max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="font-mono text-xl font-bold uppercase tracking-tight">{subject} — {board} {level}</h1>
          <div className={`font-mono text-lg font-bold tabular-nums ${timeLeft < 300 ? "text-red-600 dark:text-red-400" : ""}`}>
            {formatTime(timeLeft)}
          </div>
        </div>

        <div className="space-y-6">
          {questions.map((q) => (
            <div key={q.id} className="border-2 border-border p-4">
              <div className="mb-2 flex justify-between">
                <p className="font-mono text-sm font-bold">Q{q.id}</p>
                <p className="font-mono text-xs text-muted-foreground">[{q.marks} marks]</p>
              </div>
              <p className="mb-3 font-mono text-sm">{q.question}</p>
              <textarea
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                rows={4}
                className="w-full border-2 border-border bg-background px-3 py-2 font-mono text-sm focus:border-foreground outline-none"
                placeholder="your answer..."
              />
            </div>
          ))}
        </div>

        <button
          onClick={submitQuiz}
          disabled={loading}
          className="mt-6 w-full border-2 border-foreground py-3 font-mono text-sm font-bold uppercase hover:bg-foreground hover:text-background transition-colors disabled:opacity-30"
        >
          {loading ? "marking..." : "submit"}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-mono text-xl font-bold uppercase tracking-tight">results</h1>
        <p className="font-mono text-lg font-bold">{totalScored}/{totalMarks}</p>
      </div>

      <div className="space-y-4">
        {questions.map((q) => (
          <div key={q.id} className="border-2 border-border p-4">
            <div className="mb-2 flex justify-between">
              <p className="font-mono text-sm font-bold">Q{q.id}</p>
              <p className="font-mono text-sm font-bold">{q.aiScore ?? 0}/{q.marks}</p>
            </div>
            <p className="mb-2 font-mono text-sm">{q.question}</p>
            <p className="mb-2 font-mono text-sm text-muted-foreground">{answers[q.id] ?? "no answer"}</p>
            {q.aiFeedback && (
              <div className="mt-2 border-t border-border pt-2">
                <p className="font-mono text-xs text-muted-foreground">{q.aiFeedback}</p>
              </div>
            )}
          </div>
        ))}
      </div>

      <button
        onClick={() => { setMode("select"); setQuestions([]); setAnswers({}); }}
        className="mt-6 w-full border-2 border-foreground py-3 font-mono text-sm font-bold uppercase hover:bg-foreground hover:text-background transition-colors"
      >
        go again
      </button>
    </div>
  );
}
