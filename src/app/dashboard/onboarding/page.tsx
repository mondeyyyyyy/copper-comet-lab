"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PLATFORMS } from "@/lib/platforms";
import { TrailMark } from "@/components/logo";

type Step = "welcome" | "discord" | "accounts" | "classroom" | "subjects" | "preferences" | "done";

const UK_SUBJECTS = [
  "Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics",
  "Combined Science", "History", "Geography", "Computer Science", "French", "Spanish", "German",
  "Religious Studies", "Design Technology", "Art", "Music", "PE", "Business", "Economics",
  "Psychology", "Sociology", "Drama", "Media Studies",
];

const STEP_ORDER: Step[] = ["welcome", "discord", "accounts", "classroom", "subjects", "preferences", "done"];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [discordLinked, setDiscordLinked] = useState(false);
  const [classroomLinked, setClassroomLinked] = useState(false);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [credentials, setCredentials] = useState<Record<string, { username: string; password: string }>>({});
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [yearGroup, setYearGroup] = useState("");
  const [examBoard, setExamBoard] = useState("");
  const [spagLevel, setSpagLevel] = useState("MATCH");
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [saving, setSaving] = useState(false);

  const stepIdx = STEP_ORDER.indexOf(step);
  const next = () => setStep(STEP_ORDER[Math.min(stepIdx + 1, STEP_ORDER.length - 1)]);
  const back = () => setStep(STEP_ORDER[Math.max(stepIdx - 1, 0)]);

  const inputClass = "w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background";

  async function saveAccounts() {
    setSaving(true);
    for (const platform of selectedPlatforms) {
      const cred = credentials[platform];
      if (!cred?.username || !cred?.password) continue;
      await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform, username: cred.username, password: cred.password }),
      });
    }
    setSaving(false);
    next();
  }

  async function finish() {
    await fetch("/api/user/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjects: selectedSubjects, yearGroup, examBoard, spagLevel, autoSubmit, onboardingComplete: true }),
    });
    router.push("/dashboard");
  }

  const toggleSubject = (s: string) => {
    setSelectedSubjects((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-lg">
        {/* Progress bar */}
        <div className="mb-8 flex gap-1">
          {STEP_ORDER.map((_, i) => (
            <div key={i} className={`h-1 flex-1 transition-colors ${i <= stepIdx ? "bg-foreground" : "bg-border"}`} />
          ))}
        </div>

        {step === "welcome" && (
          <div className="text-center">
            <TrailMark size={48} className="mx-auto mb-6" />
            <h1 className="mb-2 font-mono text-xl font-bold uppercase tracking-wide">Welcome to Contrail</h1>
            <p className="mb-8 font-mono text-xs text-muted-foreground">Let&apos;s get you set up in under 2 minutes.</p>
            <div className="mb-6 border-2 border-border p-4 text-left">
              <div className="font-mono text-xs font-bold uppercase">What we&apos;ll set up:</div>
              <ul className="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
                <li>1. Link your Discord</li>
                <li>2. Connect homework platforms</li>
                <li>3. Connect Google Classroom (optional)</li>
                <li>4. Pick your subjects</li>
                <li>5. Set your preferences</li>
              </ul>
            </div>
            <button onClick={next} className="w-full border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground">
              Let&apos;s go
            </button>
          </div>
        )}

        {step === "discord" && (
          <div>
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">Link Discord</h2>
            <p className="mb-6 font-mono text-xs text-muted-foreground">We&apos;ll send notifications and updates here.</p>
            {discordLinked ? (
              <div className="mb-6 border-2 border-border p-4">
                <div className="flex items-center gap-3">
                  <div className="h-2 w-2 bg-green-800 dark:bg-green-500" />
                  <span className="font-mono text-xs font-bold uppercase">Discord Connected</span>
                </div>
              </div>
            ) : (
              <button onClick={() => setDiscordLinked(true)} className="mb-6 w-full border-2 border-border p-4 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                Link Discord Account
              </button>
            )}
            <div className="flex gap-3">
              <button onClick={back} className="flex-1 border-2 border-border py-3 font-mono text-xs font-bold uppercase text-muted-foreground hover:text-foreground transition-colors">Back</button>
              <button onClick={next} className="flex-1 border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase text-background hover:bg-background hover:text-foreground transition-colors">
                {discordLinked ? "Next" : "Skip"}
              </button>
            </div>
          </div>
        )}

        {step === "accounts" && (
          <div>
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">Connect Platforms</h2>
            <p className="mb-6 font-mono text-xs text-muted-foreground">Select the platforms you use. Everything is encrypted.</p>
            <div className="mb-6 grid grid-cols-2 gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => setSelectedPlatforms((prev) => prev.includes(p.key) ? prev.filter((k) => k !== p.key) : [...prev, p.key])}
                  className={`border-2 px-3 py-2 text-left font-mono text-xs transition ${
                    selectedPlatforms.includes(p.key) ? "border-foreground bg-foreground/5 font-bold" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
                  }`}
                >
                  {p.emoji} {p.label}
                </button>
              ))}
            </div>
            {selectedPlatforms.length > 0 && (
              <div className="mb-6 space-y-4">
                {selectedPlatforms.map((key) => {
                  const p = PLATFORMS.find((pl) => pl.key === key)!;
                  return (
                    <div key={key} className="border-2 border-border p-4">
                      <p className="mb-3 font-mono text-xs font-bold uppercase">{p.label}</p>
                      <div className="space-y-2">
                        <input type="text" placeholder="Username / Email" value={credentials[key]?.username ?? ""}
                          onChange={(e) => setCredentials((prev) => ({ ...prev, [key]: { ...prev[key], username: e.target.value, password: prev[key]?.password ?? "" } }))}
                          className={inputClass} />
                        <input type="password" placeholder="Password" value={credentials[key]?.password ?? ""}
                          onChange={(e) => setCredentials((prev) => ({ ...prev, [key]: { username: prev[key]?.username ?? "", password: e.target.value } }))}
                          className={inputClass} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={back} className="border-2 border-border px-6 py-3 font-mono text-xs font-bold uppercase text-muted-foreground hover:text-foreground transition-colors">Back</button>
              <button onClick={selectedPlatforms.length > 0 ? saveAccounts : next} disabled={saving}
                className="flex-1 border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase text-background hover:bg-background hover:text-foreground disabled:opacity-50 transition-colors">
                {saving ? "Saving..." : selectedPlatforms.length > 0 ? "Connect & Continue" : "Skip"}
              </button>
            </div>
          </div>
        )}

        {step === "classroom" && (
          <div>
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">Google Classroom</h2>
            <p className="mb-6 font-mono text-xs text-muted-foreground">Connect to auto-complete homework in your writing style. Toggle per class later.</p>
            {classroomLinked ? (
              <div className="mb-6 border-2 border-border p-4">
                <div className="flex items-center gap-3">
                  <div className="h-2 w-2 bg-green-800 dark:bg-green-500" />
                  <span className="font-mono text-xs font-bold uppercase">Connected</span>
                  <span className="font-mono text-xs text-muted-foreground">student@school.org</span>
                </div>
              </div>
            ) : (
              <button onClick={() => setClassroomLinked(true)} className="mb-6 w-full border-2 border-border p-4 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
                Connect Google Classroom
              </button>
            )}
            <div className="flex gap-3">
              <button onClick={back} className="flex-1 border-2 border-border py-3 font-mono text-xs font-bold uppercase text-muted-foreground hover:text-foreground transition-colors">Back</button>
              <button onClick={next} className="flex-1 border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase text-background hover:bg-background hover:text-foreground transition-colors">
                {classroomLinked ? "Next" : "Skip"}
              </button>
            </div>
          </div>
        )}

        {step === "subjects" && (
          <div>
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">Your Subjects</h2>
            <p className="mb-4 font-mono text-xs text-muted-foreground">Helps us personalise your experience.</p>
            <div className="mb-4 grid grid-cols-2 gap-2">
              <select value={yearGroup} onChange={(e) => setYearGroup(e.target.value)} className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase">
                <option value="">Year Group</option>
                {["Year 7", "Year 8", "Year 9", "Year 10", "Year 11", "Year 12", "Year 13"].map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
              <select value={examBoard} onChange={(e) => setExamBoard(e.target.value)} className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase">
                <option value="">Exam Board</option>
                {["AQA", "Edexcel", "OCR", "WJEC", "Eduqas", "CCEA", "SQA", "CIE"].map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div className="mb-4 flex flex-wrap gap-2">
              {UK_SUBJECTS.map((s) => (
                <button key={s} onClick={() => toggleSubject(s)}
                  className={`border-2 px-3 py-1 font-mono text-xs font-bold uppercase transition-colors ${
                    selectedSubjects.includes(s) ? "border-foreground bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
                  }`}>
                  {s}
                </button>
              ))}
            </div>
            <div className="flex gap-3">
              <button onClick={back} className="flex-1 border-2 border-border py-3 font-mono text-xs font-bold uppercase text-muted-foreground hover:text-foreground transition-colors">Back</button>
              <button onClick={next} disabled={selectedSubjects.length === 0}
                className="flex-1 border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase text-background hover:bg-background hover:text-foreground disabled:opacity-30 transition-colors">
                Next ({selectedSubjects.length})
              </button>
            </div>
          </div>
        )}

        {step === "preferences" && (
          <div>
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">Preferences</h2>
            <p className="mb-6 font-mono text-xs text-muted-foreground">Defaults. Change anytime in settings.</p>
            <div className="mb-4 border-2 border-border p-4">
              <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-2">SPaG Level</div>
              <select value={spagLevel} onChange={(e) => setSpagLevel(e.target.value)} className="w-full border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold">
                <option value="MATCH">Match my writing style</option>
                <option value="LOW">Low (casual)</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High (formal)</option>
              </select>
            </div>
            <div className="mb-6 border-2 border-border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono text-xs font-bold uppercase">Auto-Submit</div>
                  <div className="font-mono text-[10px] text-muted-foreground mt-1">Submit completed work without manual review</div>
                </div>
                <button onClick={() => setAutoSubmit(!autoSubmit)}
                  className={`border-2 px-4 py-1 font-mono text-xs font-bold uppercase transition-colors ${autoSubmit ? "border-foreground bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}>
                  {autoSubmit ? "ON" : "OFF"}
                </button>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={back} className="flex-1 border-2 border-border py-3 font-mono text-xs font-bold uppercase text-muted-foreground hover:text-foreground transition-colors">Back</button>
              <button onClick={next} className="flex-1 border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase text-background hover:bg-background hover:text-foreground transition-colors">Next</button>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="text-center">
            <TrailMark size={48} className="mx-auto mb-6" />
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">You&apos;re set</h2>
            <p className="mb-6 font-mono text-xs text-muted-foreground">Done before you wake up.</p>
            <div className="mb-6 border-2 border-border p-4 text-left space-y-2">
              {discordLinked && <div className="flex items-center gap-2 font-mono text-xs"><div className="h-1.5 w-1.5 bg-green-800 dark:bg-green-500" /> Discord linked</div>}
              {selectedPlatforms.length > 0 && <div className="flex items-center gap-2 font-mono text-xs"><div className="h-1.5 w-1.5 bg-green-800 dark:bg-green-500" /> {selectedPlatforms.length} platform{selectedPlatforms.length > 1 ? "s" : ""} connected</div>}
              {classroomLinked && <div className="flex items-center gap-2 font-mono text-xs"><div className="h-1.5 w-1.5 bg-green-800 dark:bg-green-500" /> Google Classroom connected</div>}
              <div className="flex items-center gap-2 font-mono text-xs"><div className="h-1.5 w-1.5 bg-green-800 dark:bg-green-500" /> {selectedSubjects.length} subjects</div>
              {yearGroup && <div className="flex items-center gap-2 font-mono text-xs"><div className="h-1.5 w-1.5 bg-green-800 dark:bg-green-500" /> {yearGroup}</div>}
              {examBoard && <div className="flex items-center gap-2 font-mono text-xs"><div className="h-1.5 w-1.5 bg-green-800 dark:bg-green-500" /> {examBoard}</div>}
            </div>
            <button onClick={finish} className="w-full border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground">
              Go to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
