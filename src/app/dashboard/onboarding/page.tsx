"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PLATFORMS } from "@/lib/platforms";
import { TrailMark } from "@/components/logo";

type Step = "welcome" | "accounts" | "schedule" | "done";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [credentials, setCredentials] = useState<Record<string, { username: string; password: string }>>({});
  const [saving, setSaving] = useState(false);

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
    setStep("schedule");
  }

  async function finish() {
    await fetch("/api/user", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onboardingComplete: true }),
    });
    router.push("/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-lg">
        {step === "welcome" && (
          <div className="text-center">
            <TrailMark size={48} className="mx-auto mb-6" />
            <h1 className="mb-2 font-mono text-xl font-bold uppercase tracking-wide">Welcome to Contrail</h1>
            <p className="mb-8 font-mono text-xs text-muted-foreground">Let&apos;s get your homework platforms connected. This takes about 2 minutes.</p>
            <button
              onClick={() => setStep("accounts")}
              className="border-2 border-foreground bg-foreground px-8 py-3 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
            >
              Get started
            </button>
          </div>
        )}

        {step === "accounts" && (
          <div>
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">Connect your platforms</h2>
            <p className="mb-6 font-mono text-xs text-muted-foreground">Select the platforms you use, then enter your login details. Everything is encrypted.</p>

            <div className="mb-6 grid grid-cols-2 gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p.key}
                  onClick={() =>
                    setSelectedPlatforms((prev) =>
                      prev.includes(p.key) ? prev.filter((k) => k !== p.key) : [...prev, p.key]
                    )
                  }
                  className={`border-2 px-3 py-2 text-left font-mono text-xs transition ${
                    selectedPlatforms.includes(p.key)
                      ? "border-foreground bg-foreground/5 font-bold"
                      : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
                  }`}
                >
                  {p.label}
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
                        <input
                          type="text"
                          placeholder="Username / Email"
                          value={credentials[key]?.username ?? ""}
                          onChange={(e) =>
                            setCredentials((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], username: e.target.value, password: prev[key]?.password ?? "" },
                            }))
                          }
                          className={inputClass}
                        />
                        <input
                          type="password"
                          placeholder="Password"
                          value={credentials[key]?.password ?? ""}
                          onChange={(e) =>
                            setCredentials((prev) => ({
                              ...prev,
                              [key]: { username: prev[key]?.username ?? "", password: e.target.value },
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => setStep("welcome")} className="border-2 border-foreground px-6 py-2.5 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background">
                Back
              </button>
              <button
                onClick={saveAccounts}
                disabled={saving || selectedPlatforms.length === 0}
                className="flex-1 border-2 border-foreground bg-foreground py-2.5 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
              >
                {saving ? "Saving..." : "Connect & Continue"}
              </button>
            </div>
          </div>
        )}

        {step === "schedule" && (
          <div className="text-center">
            <h2 className="mb-2 font-mono text-lg font-bold uppercase tracking-wide">You&apos;re all set</h2>
            <p className="mb-4 font-mono text-xs text-muted-foreground">
              Your accounts are connected. Set up weekly schedules from the dashboard, or run tasks on demand.
            </p>
            <button
              onClick={finish}
              className="border-2 border-foreground bg-foreground px-8 py-3 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
            >
              Go to Dashboard
            </button>
          </div>
        )}

        {/* Progress indicators */}
        <div className="mt-8 flex justify-center gap-2">
          {(["welcome", "accounts", "schedule"] as const).map((s) => (
            <div
              key={s}
              className={`h-1 w-8 transition ${
                step === s ? "bg-foreground" : "bg-border"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
