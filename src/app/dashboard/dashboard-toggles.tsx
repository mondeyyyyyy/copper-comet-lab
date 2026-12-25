"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function DashboardToggles({
  holidayMode,
  examMode,
  classroomEnabled,
}: {
  holidayMode: boolean;
  examMode: boolean;
  classroomEnabled: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);

  async function toggle(field: string, current: boolean) {
    setLoading(field);
    await fetch("/api/user/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !current }),
    });
    setLoading(null);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-3">
      <ToggleButton
        label={holidayMode ? "🏖️ Holiday Off" : "🏖️ Holiday On"}
        active={holidayMode}
        loading={loading === "holidayMode"}
        onClick={() => toggle("holidayMode", holidayMode)}
      />
      <ToggleButton
        label={examMode ? "📝 Exam Off" : "📝 Exam On"}
        active={examMode}
        loading={loading === "examMode"}
        onClick={() => toggle("examMode", examMode)}
      />
      <ToggleButton
        label={classroomEnabled ? "📚 Classroom Off" : "📚 Classroom On"}
        active={classroomEnabled}
        loading={loading === "classroomEnabled"}
        onClick={() => toggle("classroomEnabled", classroomEnabled)}
      />
      <a
        href="/dashboard/jobs"
        className="inline-flex items-center rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
      >
        🚀 Run All
      </a>
    </div>
  );
}

function ToggleButton({
  label,
  active,
  loading,
  onClick,
}: {
  label: string;
  active: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
        active
          ? "bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30"
          : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white"
      } disabled:opacity-50`}
    >
      {loading ? "..." : label}
    </button>
  );
}
