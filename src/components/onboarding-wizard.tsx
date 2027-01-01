"use client";

import { useState } from "react";

type Step = "welcome" | "account" | "preferences" | "discord" | "done";

export function OnboardingWizard({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<Step>("welcome");
  const [platform, setPlatform] = useState("");
  const [year, setYear] = useState("");
  const [accuracy, setAccuracy] = useState("85");

  const steps: Step[] = ["welcome", "account", "preferences", "discord", "done"];
  const currentIdx = steps.indexOf(step);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90">
      <div className="w-full max-w-md border-2 border-foreground bg-background p-8">
        <div className="flex gap-1 mb-6">
          {steps.map((_, i) => (
            <div
              key={i}
              className={`h-1 flex-1 ${i <= currentIdx ? "bg-foreground" : "bg-foreground/20"}`}
            />
          ))}
        </div>

        {step === "welcome" && (
          <div className="space-y-4">
            <h2 className="font-mono text-lg font-bold uppercase tracking-wide">welcome to contrail</h2>
            <p className="font-mono text-sm text-muted-foreground">
              lets get you set up. takes about 2 minutes
            </p>
            <button
              onClick={() => setStep("account")}
              className="w-full border-2 border-foreground bg-foreground text-background py-3 font-mono text-sm font-bold uppercase hover:opacity-80"
            >
              get started
            </button>
          </div>
        )}

        {step === "account" && (
          <div className="space-y-4">
            <h2 className="font-mono text-lg font-bold uppercase tracking-wide">your school platform</h2>
            <p className="font-mono text-sm text-muted-foreground">
              which platform does your school use?
            </p>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm"
            >
              <option value="">pick one</option>
              <option value="classcharts">ClassCharts</option>
              <option value="satchelone">Satchel One</option>
              <option value="sparx-maths">Sparx Maths</option>
              <option value="sparx-reader">Sparx Reader</option>
              <option value="educake">Educake</option>
              <option value="seneca">Seneca</option>
              <option value="mathswatch">MathsWatch</option>
              <option value="hegarty">Hegarty Maths</option>
              <option value="century">Century Tech</option>
              <option value="other">other</option>
            </select>
            <div className="space-y-2">
              <label className="font-mono text-xs font-bold uppercase tracking-widest">year group</label>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm"
              >
                <option value="">select</option>
                <option value="7">Year 7</option>
                <option value="8">Year 8</option>
                <option value="9">Year 9</option>
                <option value="10">Year 10</option>
                <option value="11">Year 11</option>
                <option value="12">Year 12</option>
                <option value="13">Year 13</option>
              </select>
            </div>
            <button
              onClick={() => setStep("preferences")}
              disabled={!platform || !year}
              className="w-full border-2 border-foreground bg-foreground text-background py-3 font-mono text-sm font-bold uppercase hover:opacity-80 disabled:opacity-40"
            >
              next
            </button>
          </div>
        )}

        {step === "preferences" && (
          <div className="space-y-4">
            <h2 className="font-mono text-lg font-bold uppercase tracking-wide">how you want it done</h2>
            <div className="space-y-2">
              <label className="font-mono text-xs font-bold uppercase tracking-widest">
                target accuracy: {accuracy}%
              </label>
              <input
                type="range"
                min="60"
                max="100"
                value={accuracy}
                onChange={(e) => setAccuracy(e.target.value)}
                className="w-full"
              />
              <div className="flex justify-between font-mono text-xs text-muted-foreground">
                <span>chill (60%)</span>
                <span>perfect (100%)</span>
              </div>
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              you can change all this later in settings
            </p>
            <button
              onClick={async () => {
                await fetch("/api/onboarding", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ platform, year: parseInt(year), accuracy: parseInt(accuracy) }),
                });
                setStep("discord");
              }}
              className="w-full border-2 border-foreground bg-foreground text-background py-3 font-mono text-sm font-bold uppercase hover:opacity-80"
            >
              save
            </button>
          </div>
        )}

        {step === "discord" && (
          <div className="space-y-4">
            <h2 className="font-mono text-lg font-bold uppercase tracking-wide">join the server</h2>
            <p className="font-mono text-sm text-muted-foreground">
              this is where you get updates, support from rio, and access to the bot commands
            </p>
            <a
              href={process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full border-2 border-foreground bg-foreground text-background py-3 font-mono text-sm font-bold uppercase text-center hover:opacity-80"
            >
              join discord
            </a>
            <button
              onClick={() => setStep("done")}
              className="w-full border-2 border-foreground py-3 font-mono text-sm font-bold uppercase hover:bg-foreground/10"
            >
              skip for now
            </button>
          </div>
        )}

        {step === "done" && (
          <div className="space-y-4">
            <h2 className="font-mono text-lg font-bold uppercase tracking-wide">youre all set</h2>
            <p className="font-mono text-sm text-muted-foreground">
              add your login in the accounts page and contrail handles the rest
            </p>
            <button
              onClick={onComplete}
              className="w-full border-2 border-foreground bg-foreground text-background py-3 font-mono text-sm font-bold uppercase hover:opacity-80"
            >
              go to dashboard
            </button>
          </div>
        )}

        {step !== "welcome" && step !== "done" && (
          <button
            onClick={() => setStep(steps[currentIdx - 1])}
            className="mt-3 font-mono text-xs text-muted-foreground hover:text-foreground"
          >
            back
          </button>
        )}
      </div>
    </div>
  );
}
