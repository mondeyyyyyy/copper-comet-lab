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
}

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
      <h1 className="font-mono text-2xl font-bold uppercase tracking-wide">Settings</h1>

      <section className="border-2 border-foreground p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest">Account</h2>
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

      <section className="border-2 border-destructive/50 p-6">
        <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-widest text-destructive">
          Danger Zone
        </h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-sm font-bold uppercase">Wipe Activity</p>
            <p className="font-mono text-xs text-muted-foreground">Delete all activity logs and answer memory</p>
          </div>
          <button
            onClick={async () => {
              if (!confirm("This will permanently delete all your activity logs and saved answers. Continue?")) return;
              await fetch("/api/activity", { method: "DELETE" });
            }}
            className="border-2 border-destructive px-4 py-2 font-mono text-xs font-bold uppercase text-destructive transition-colors hover:bg-destructive hover:text-background"
          >
            Wipe Data
          </button>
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
