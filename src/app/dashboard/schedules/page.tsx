"use client";

import { useState, useEffect } from "react";
import { PLATFORMS } from "@/lib/platforms";

interface Schedule {
  id: string;
  platform: string;
  dayOfWeek: number;
  timeOfDay: string;
  enabled: boolean;
  task: string;
  lastRunAt: string | null;
  nextRunAt: string | null;
}

interface Account {
  id: string;
  platform: string;
  nickname: string | null;
  username: string;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SchedulesPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [platform, setPlatform] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [timeOfDay, setTimeOfDay] = useState("16:00");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/schedules").then((r) => r.json()),
      fetch("/api/accounts").then((r) => r.json()),
    ]).then(([s, a]) => {
      setSchedules(s);
      setAccounts(a);
      setLoading(false);
    });
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const account = accounts.find((a) => a.platform === platform);
    if (!account) {
      setError("No account connected for this platform");
      return;
    }

    const res = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accountId: account.id,
        platform,
        dayOfWeek,
        timeOfDay,
      }),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to create schedule");
      return;
    }

    setShowAdd(false);
    const updated = await fetch("/api/schedules").then((r) => r.json());
    setSchedules(updated);
  }

  async function toggleSchedule(id: string, enabled: boolean) {
    await fetch(`/api/schedules/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !enabled }),
    });
    const updated = await fetch("/api/schedules").then((r) => r.json());
    setSchedules(updated);
  }

  async function deleteSchedule(id: string) {
    if (!confirm("Delete this schedule?")) return;
    await fetch(`/api/schedules/${id}`, { method: "DELETE" });
    const updated = await fetch("/api/schedules").then((r) => r.json());
    setSchedules(updated);
  }

  const scheduledPlatforms = new Set(schedules.map((s) => s.platform));
  const availablePlatforms = accounts
    .filter((a) => !scheduledPlatforms.has(a.platform))
    .map((a) => PLATFORMS.find((p) => p.key === a.platform))
    .filter(Boolean);

  const selectClass = "flex h-10 w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background";

  if (loading) {
    return <div className="font-mono text-sm text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Schedules</h1>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            Automate your homework on a weekly schedule
          </p>
        </div>
        {availablePlatforms.length > 0 && (
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="border-2 border-foreground bg-foreground px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
          >
            {showAdd ? "Cancel" : "Add schedule"}
          </button>
        )}
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="border-2 border-border p-6 space-y-4">
          {error && (
            <div className="border-2 border-destructive p-3 font-mono text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="font-mono text-xs font-bold uppercase tracking-wide">Platform</label>
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} required className={selectClass}>
                <option value="">Select...</option>
                {availablePlatforms.map((p) => (
                  <option key={p!.key} value={p!.key}>{p!.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-xs font-bold uppercase tracking-wide">Day</label>
              <select value={dayOfWeek} onChange={(e) => setDayOfWeek(parseInt(e.target.value))} className={selectClass}>
                {DAYS.map((d, i) => (
                  <option key={i} value={i}>{d}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-xs font-bold uppercase tracking-wide">Time</label>
              <input type="time" value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} className={selectClass} />
            </div>
          </div>

          <button
            type="submit"
            className="border-2 border-foreground bg-foreground px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
          >
            Create schedule
          </button>
        </form>
      )}

      {schedules.length === 0 ? (
        <div className="border-2 border-dashed border-muted-foreground/30 p-12 text-center">
          <p className="font-mono text-sm text-muted-foreground">No schedules set up</p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            Connect an account first, then set up a weekly schedule
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {schedules.map((schedule) => {
            const platformInfo = PLATFORMS.find((p) => p.key === schedule.platform);
            const platformLabel = platformInfo?.label ?? schedule.platform;
            return (
              <div key={schedule.id} className="flex items-center justify-between border-2 border-border p-4">
                <div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-block h-2 w-2 ${schedule.enabled ? "bg-green-800" : "bg-red-800"}`} />
                    <span className="font-mono text-sm font-bold uppercase">{platformLabel}</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    Every {DAYS[schedule.dayOfWeek]} at {schedule.timeOfDay}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => toggleSchedule(schedule.id, schedule.enabled)}
                    className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
                  >
                    {schedule.enabled ? "Pause" : "Enable"}
                  </button>
                  <button
                    onClick={() => deleteSchedule(schedule.id)}
                    className="border-2 border-destructive px-3 py-1 font-mono text-xs font-bold uppercase tracking-wide text-destructive transition-colors hover:bg-destructive hover:text-background"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
