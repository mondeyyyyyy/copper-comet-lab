"use client";

import { useEffect, useState } from "react";

interface UserProfile {
  name: string | null;
  holidayMode: boolean;
  examMode: boolean;
  classroomEnabled: boolean;
  theme: { accent?: string } | null;
  referralCode: string;
  credits: number;
  tier: string;
  tierExpiresAt: string | null;
  yearGroup: number | null;
  examBoard: string | null;
  spagLevel: number | null;
  textbooks: Record<string, string> | null;
}

const EXAM_BOARDS = ["AQA", "Edexcel", "OCR", "WJEC", "Eduqas", "CCEA", "SQA", "CIE"];
const SPAG_LABELS: Record<number, string> = { 1: "messy", 2: "below avg", 3: "normal", 4: "tidy", 5: "near perfect" };

export default function SettingsPage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/user").then((r) => r.json()).then(setUser);
  }, []);

  async function toggle(field: string, value: boolean) {
    setSaving(true);
    await fetch("/api/user", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });
    setUser((prev) => prev ? { ...prev, [field]: value } : prev);
    setSaving(false);
  }

  if (!user) return <div className="p-6 font-mono text-sm text-muted-foreground">Loading...</div>;

  return (
    <div className="space-y-8">
      <h1 className="font-mono text-2xl font-bold uppercase tracking-tight">settings</h1>

      <section className="border-2 border-foreground p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest">account</h2>
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-foreground/20 pb-3">
            <div>
              <p className="font-mono text-sm font-bold uppercase">Tier</p>
              <p className="font-mono text-xs text-muted-foreground">
                {user.tier} {user.tierExpiresAt && `/ Expires ${new Date(user.tierExpiresAt).toLocaleDateString("en-GB")}`}
              </p>
            </div>
            <span className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase">
              {user.tier}
            </span>
          </div>
          <div className="flex items-center justify-between border-b border-foreground/20 pb-3">
            <div>
              <p className="font-mono text-sm font-bold uppercase">Credits</p>
              <p className="font-mono text-xs text-muted-foreground">Applied to your next payment</p>
            </div>
            <span className="font-mono text-sm font-bold">{"\u00A3"}{(user.credits / 100).toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-sm font-bold uppercase">Referral Code</p>
              <p className="font-mono text-xs text-muted-foreground">Share to earn credit</p>
            </div>
            <code className="border-2 border-foreground bg-background px-3 py-1 font-mono text-sm font-bold">
              {user.referralCode}
            </code>
          </div>
        </div>
      </section>

      <section className="border-2 border-foreground p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest">Automation</h2>
        <div className="space-y-4">
          <ToggleRow
            label="Holiday Mode"
            description="Pause all schedules and job processing"
            checked={user.holidayMode}
            onChange={(v) => toggle("holidayMode", v)}
            disabled={saving}
          />
          <ToggleRow
            label="Exam Mode"
            description="Pause all automation for revision"
            checked={user.examMode}
            onChange={(v) => toggle("examMode", v)}
            disabled={saving}
          />
          <ToggleRow
            label="Classroom Automation"
            description="Auto-generate drafts for Google Classroom"
            checked={user.classroomEnabled}
            onChange={(v) => toggle("classroomEnabled", v)}
            disabled={saving}
          />
        </div>
      </section>

      <section className="border-2 border-foreground p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest">notifications</h2>
        <p className="mb-4 font-mono text-xs text-muted-foreground">how do you want to hear about stuff</p>
        <div className="space-y-4">
          <ToggleRow label="Discord DMs" description="rio will dm you when jobs finish or fail" checked={true} onChange={() => {}} disabled={saving} />
          <ToggleRow label="Email" description="get an email when payments are confirmed" checked={false} onChange={() => {}} disabled={saving} />
          <ToggleRow label="Dashboard only" description="just check the dashboard yourself" checked={false} onChange={() => {}} disabled={saving} />
        </div>
      </section>

      <section className="border-2 border-foreground p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest">classroom</h2>
        <p className="mb-4 font-mono text-xs text-muted-foreground">these sync with your discord settings too</p>
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-foreground/20 pb-3">
            <div>
              <p className="font-mono text-sm font-bold uppercase">year group</p>
              <p className="font-mono text-xs text-muted-foreground">which year are you in</p>
            </div>
            <select
              value={user.yearGroup ?? ""}
              onChange={async (e) => {
                const v = e.target.value ? parseInt(e.target.value) : null;
                setSaving(true);
                await fetch("/api/user", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ yearGroup: v }),
                });
                setUser((prev) => prev ? { ...prev, yearGroup: v } : prev);
                setSaving(false);
              }}
              className="border-2 border-foreground bg-background px-3 py-1 font-mono text-xs uppercase"
            >
              <option value="">not set</option>
              {[7, 8, 9, 10, 11, 12, 13].map((y) => (
                <option key={y} value={y}>Year {y}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between border-b border-foreground/20 pb-3">
            <div>
              <p className="font-mono text-sm font-bold uppercase">exam board</p>
              <p className="font-mono text-xs text-muted-foreground">your main exam board</p>
            </div>
            <select
              value={user.examBoard ?? ""}
              onChange={async (e) => {
                const v = e.target.value || null;
                setSaving(true);
                await fetch("/api/user", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ examBoard: v }),
                });
                setUser((prev) => prev ? { ...prev, examBoard: v } : prev);
                setSaving(false);
              }}
              className="border-2 border-foreground bg-background px-3 py-1 font-mono text-xs uppercase"
            >
              <option value="">not set</option>
              {EXAM_BOARDS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between border-b border-foreground/20 pb-3">
            <div>
              <p className="font-mono text-sm font-bold uppercase">spag level</p>
              <p className="font-mono text-xs text-muted-foreground">how neat is your writing usually</p>
            </div>
            <select
              value={user.spagLevel ?? 3}
              onChange={async (e) => {
                const v = parseInt(e.target.value);
                setSaving(true);
                await fetch("/api/user", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ spagLevel: v }),
                });
                setUser((prev) => prev ? { ...prev, spagLevel: v } : prev);
                setSaving(false);
              }}
              className="border-2 border-foreground bg-background px-3 py-1 font-mono text-xs uppercase"
            >
              {[1, 2, 3, 4, 5].map((l) => (
                <option key={l} value={l}>{l} ({SPAG_LABELS[l]})</option>
              ))}
            </select>
          </div>
          <div className="border-b border-foreground/20 pb-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="font-mono text-sm font-bold uppercase">textbooks</p>
                <p className="font-mono text-xs text-muted-foreground">per subject, so answers match what youve been taught</p>
              </div>
            </div>
            <div className="space-y-1">
              {Object.entries(user.textbooks ?? {}).map(([subj, book]) => (
                <div key={subj} className="flex items-center gap-2 font-mono text-xs">
                  <span className="uppercase font-bold w-24">{subj}</span>
                  <span className="opacity-70">{book}</span>
                  <button
                    onClick={async () => {
                      const updated = { ...(user.textbooks ?? {}) };
                      delete updated[subj];
                      setSaving(true);
                      await fetch("/api/user", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ textbooks: updated }),
                      });
                      setUser((prev) => prev ? { ...prev, textbooks: updated } : prev);
                      setSaving(false);
                    }}
                    className="text-destructive text-[10px] uppercase hover:underline"
                  >
                    remove
                  </button>
                </div>
              ))}
              {Object.keys(user.textbooks ?? {}).length === 0 && (
                <p className="font-mono text-xs opacity-40">none yet. add from discord with /settings textbook</p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="border-2 border-yellow-600/50 dark:border-yellow-500/50 p-6">
        <h2 className="mb-2 font-mono text-sm font-bold uppercase tracking-widest">emergency stop</h2>
        <p className="mb-4 font-mono text-xs text-muted-foreground">kills all running jobs and pauses every schedule. use if something goes wrong.</p>
        <button
          onClick={async () => {
            if (!confirm("this will cancel all running jobs and pause all your schedules. you sure?")) return;
            const res = await fetch("/api/user/emergency-stop", { method: "POST" });
            const data = await res.json();
            alert(data.message ?? "done");
          }}
          className="border-2 border-yellow-600 dark:border-yellow-500 px-5 py-2.5 font-mono text-xs font-bold uppercase text-yellow-600 dark:text-yellow-500 transition-colors hover:bg-yellow-600 hover:text-background dark:hover:bg-yellow-500 dark:hover:text-background"
        >
          stop everything
        </button>
      </section>

      <section className="border-2 border-destructive/50 p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest text-destructive">
          danger zone
        </h2>
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-foreground/20 pb-3">
            <div>
              <p className="font-mono text-sm font-bold uppercase">wipe activity</p>
              <p className="font-mono text-xs text-muted-foreground">deletes all your logs and saved answers. gone forever.</p>
            </div>
            <button
              onClick={async () => {
                if (!confirm("this nukes all your activity logs and answers. no going back.")) return;
                await fetch("/api/activity", { method: "DELETE" });
              }}
              className="border-2 border-destructive px-4 py-2 font-mono text-xs font-bold uppercase text-destructive transition-colors hover:bg-destructive hover:text-background"
            >
              wipe
            </button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-sm font-bold uppercase">delete account</p>
              <p className="font-mono text-xs text-muted-foreground">removes everything. accounts, jobs, schedules, all of it.</p>
            </div>
            <button
              onClick={async () => {
                const pw = prompt("type your password to confirm deletion:");
                if (!pw) return;
                const res = await fetch("/api/user/delete", {
                  method: "DELETE",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ password: pw }),
                });
                if (res.ok) {
                  window.location.href = "/login";
                } else {
                  const data = await res.json();
                  alert(data.error ?? "something went wrong");
                }
              }}
              className="border-2 border-destructive px-4 py-2 font-mono text-xs font-bold uppercase text-destructive transition-colors hover:bg-destructive hover:text-background"
            >
              delete
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between border-b border-foreground/20 pb-3 last:border-b-0 last:pb-0">
      <div>
        <p className="font-mono text-sm font-bold uppercase">{label}</p>
        <p className="font-mono text-xs text-muted-foreground">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className={`border-2 border-foreground px-4 py-1 font-mono text-xs font-bold uppercase transition-colors ${
          checked
            ? "bg-foreground text-background"
            : "bg-background text-foreground"
        } ${disabled ? "opacity-50" : "hover:bg-foreground hover:text-background"}`}
      >
        {checked ? "ON" : "OFF"}
      </button>
    </div>
  );
}
