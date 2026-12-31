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

  if (!user) return <div className="p-6 text-zinc-500">Loading...</div>;

  return (
    <div className="space-y-8 p-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* Account */}
      <section className="rounded-xl border border-white/5 bg-zinc-900/50 p-6">
        <h2 className="mb-4 text-lg font-semibold">Account</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Tier</p>
              <p className="text-sm text-zinc-500">
                {user.tier} {user.tierExpiresAt && `• Expires ${new Date(user.tierExpiresAt).toLocaleDateString()}`}
              </p>
            </div>
            <span className={`rounded-md px-3 py-1 text-xs font-medium ${
              user.tier === "PLUS" ? "bg-indigo-500/20 text-indigo-400" :
              user.tier === "STARTER" ? "bg-blue-500/20 text-blue-400" :
              user.tier === "TRIAL" ? "bg-green-500/20 text-green-400" :
              "bg-red-500/20 text-red-400"
            }`}>
              {user.tier}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Credits</p>
              <p className="text-sm text-zinc-500">Applied to your next payment</p>
            </div>
            <span className="text-sm text-zinc-400">£{(user.credits / 100).toFixed(2)}</span>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Referral Code</p>
              <p className="text-sm text-zinc-500">Share to earn £1 credit each</p>
            </div>
            <code className="rounded bg-zinc-800 px-3 py-1 text-sm text-indigo-400">{user.referralCode}</code>
          </div>
        </div>
      </section>

      {/* Toggles */}
      <section className="rounded-xl border border-white/5 bg-zinc-900/50 p-6">
        <h2 className="mb-4 text-lg font-semibold">Automation</h2>
        <div className="space-y-4">
          <ToggleRow
            label="Holiday Mode"
            description="Pause all schedules and job processing during school holidays"
            checked={user.holidayMode}
            onChange={(v) => toggle("holidayMode", v)}
            disabled={saving}
          />
          <ToggleRow
            label="Exam Mode"
            description="Pause all automation — study without Contrail running anything"
            checked={user.examMode}
            onChange={(v) => toggle("examMode", v)}
            disabled={saving}
          />
          <ToggleRow
            label="Classroom Automation"
            description="Auto-generate drafts for Google Classroom assignments"
            checked={user.classroomEnabled}
            onChange={(v) => toggle("classroomEnabled", v)}
            disabled={saving}
          />
        </div>
      </section>

      {/* Danger Zone */}
      <section className="rounded-xl border border-red-500/20 bg-zinc-900/50 p-6">
        <h2 className="mb-4 text-lg font-semibold text-red-400">Danger Zone</h2>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Wipe Activity</p>
            <p className="text-sm text-zinc-500">Delete all activity logs and answer memory</p>
          </div>
          <button
            onClick={async () => {
              if (!confirm("This will permanently delete all your activity logs and saved answers. Continue?")) return;
              await fetch("/api/activity", { method: "DELETE" });
            }}
            className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 transition hover:bg-red-500/10"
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
    <div className="flex items-center justify-between">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-zinc-500">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        disabled={disabled}
        className={`relative h-6 w-11 rounded-full transition ${
          checked ? "bg-indigo-500" : "bg-zinc-700"
        } ${disabled ? "opacity-50" : ""}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}
