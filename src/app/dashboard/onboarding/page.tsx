"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PLATFORMS } from "@/lib/platforms";
import { DeltaMark } from "@/components/logo";

type Step = "welcome" | "accounts" | "schedule" | "done";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [credentials, setCredentials] = useState<Record<string, { username: string; password: string }>>({});
  const [saving, setSaving] = useState(false);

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
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4">
      <div className="w-full max-w-lg">
        {step === "welcome" && (
          <div className="text-center">
            <DeltaMark size={48} className="mx-auto mb-6" />
            <h1 className="mb-2 text-2xl font-bold text-white">Welcome to Contrail</h1>
            <p className="mb-8 text-zinc-500">Let&apos;s get your homework platforms connected. This takes about 2 minutes.</p>
            <button
              onClick={() => setStep("accounts")}
              className="rounded-lg bg-indigo-500 px-8 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
            >
              Get started
            </button>
          </div>
        )}

        {step === "accounts" && (
          <div>
            <h2 className="mb-2 text-xl font-bold text-white">Connect your platforms</h2>
            <p className="mb-6 text-sm text-zinc-500">Select the platforms you use, then enter your login details. Everything is encrypted.</p>

            <div className="mb-6 grid grid-cols-2 gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p.key}
                  onClick={() =>
                    setSelectedPlatforms((prev) =>
                      prev.includes(p.key) ? prev.filter((k) => k !== p.key) : [...prev, p.key]
                    )
                  }
                  className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                    selectedPlatforms.includes(p.key)
                      ? "border-indigo-500 bg-indigo-500/10 text-white"
                      : "border-white/5 bg-zinc-900/50 text-zinc-400 hover:border-white/10"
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
                    <div key={key} className="rounded-lg border border-white/5 bg-zinc-900/50 p-4">
                      <p className="mb-3 text-sm font-medium text-white">{p.label}</p>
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
                          className="w-full rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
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
                          className="w-full rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => setStep("welcome")} className="rounded-lg border border-white/10 px-6 py-2.5 text-sm text-zinc-400 transition hover:text-white">
                Back
              </button>
              <button
                onClick={saveAccounts}
                disabled={saving || selectedPlatforms.length === 0}
                className="flex-1 rounded-lg bg-indigo-500 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Connect & Continue"}
              </button>
            </div>
          </div>
        )}

        {step === "schedule" && (
          <div className="text-center">
            <h2 className="mb-2 text-xl font-bold text-white">You&apos;re all set!</h2>
            <p className="mb-4 text-sm text-zinc-500">
              Your accounts are connected. You can set up weekly schedules from the dashboard, or run tasks on demand anytime.
            </p>
            <p className="mb-8 text-xs text-zinc-600">
              Pro tip: Set up a schedule for each platform so Contrail handles everything automatically.
            </p>
            <button
              onClick={finish}
              className="rounded-lg bg-indigo-500 px-8 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
            >
              Go to Dashboard
            </button>
          </div>
        )}

        {/* Progress dots */}
        <div className="mt-8 flex justify-center gap-2">
          {(["welcome", "accounts", "schedule"] as const).map((s) => (
            <div
              key={s}
              className={`h-1.5 w-8 rounded-full transition ${
                step === s ? "bg-indigo-500" : "bg-zinc-800"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
