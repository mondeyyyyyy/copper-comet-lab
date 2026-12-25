"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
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

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Schedules</h1>
          <p className="text-sm text-muted-foreground">
            Automate your homework on a weekly schedule
          </p>
        </div>
        {availablePlatforms.length > 0 && (
          <Button onClick={() => setShowAdd(!showAdd)}>
            {showAdd ? "Cancel" : "Add schedule"}
          </Button>
        )}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-border bg-card p-6 space-y-4"
        >
          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                required
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select...</option>
                {availablePlatforms.map((p) => (
                  <option key={p!.key} value={p!.key}>
                    {p!.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Day</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(parseInt(e.target.value))}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {DAYS.map((d, i) => (
                  <option key={i} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Time</label>
              <input
                type="time"
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <Button type="submit">Create schedule</Button>
        </form>
      )}

      {schedules.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground">No schedules set up</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect an account first, then set up a weekly schedule
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {schedules.map((schedule) => {
            const platformLabel =
              PLATFORMS.find((p) => p.key === schedule.platform)?.label ??
              schedule.platform;
            return (
              <div
                key={schedule.id}
                className="flex items-center justify-between rounded-lg border border-border bg-card p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{platformLabel}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-xs ${
                        schedule.enabled
                          ? "bg-green-500/10 text-green-500"
                          : "bg-gray-500/10 text-gray-400"
                      }`}
                    >
                      {schedule.enabled ? "Active" : "Paused"}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Every {DAYS[schedule.dayOfWeek]} at {schedule.timeOfDay}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      toggleSchedule(schedule.id, schedule.enabled)
                    }
                  >
                    {schedule.enabled ? "Pause" : "Enable"}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => deleteSchedule(schedule.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
