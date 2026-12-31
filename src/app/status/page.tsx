"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DeltaMark } from "@/components/logo";

interface PlatformStatus {
  key: string;
  label: string;
  status: "operational" | "degraded" | "down" | "unknown";
  recentJobs: number;
  successRate: number | null;
}

interface StatusData {
  overall: string;
  platforms: PlatformStatus[];
  timestamp: string;
}

const statusColors = {
  operational: "bg-green-500",
  degraded: "bg-yellow-500",
  down: "bg-red-500",
  unknown: "bg-zinc-500",
};

const statusLabels = {
  operational: "Operational",
  degraded: "Degraded",
  down: "Down",
  unknown: "No data",
};

export default function StatusPage() {
  const [data, setData] = useState<StatusData | null>(null);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setData);
    const interval = setInterval(() => {
      fetch("/api/status").then((r) => r.json()).then(setData);
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      <nav className="border-b border-white/5">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <DeltaMark size={22} />
            <span className="text-[15px] font-semibold tracking-tight">Contrail</span>
          </Link>
          <span className="text-sm text-zinc-500">System Status</span>
        </div>
      </nav>

      <div className="mx-auto max-w-3xl px-6 py-12">
        {!data ? (
          <p className="text-zinc-500">Loading...</p>
        ) : (
          <>
            <div className={`mb-8 rounded-xl p-6 ${
              data.overall === "operational" ? "bg-green-500/10 border border-green-500/20" :
              data.overall === "degraded" ? "bg-yellow-500/10 border border-yellow-500/20" :
              "bg-red-500/10 border border-red-500/20"
            }`}>
              <div className="flex items-center gap-3">
                <div className={`h-3 w-3 rounded-full ${statusColors[data.overall as keyof typeof statusColors] ?? statusColors.unknown}`} />
                <h1 className="text-xl font-bold">
                  {data.overall === "operational" ? "All Systems Operational" :
                   data.overall === "degraded" ? "Some Systems Degraded" :
                   "System Issues Detected"}
                </h1>
              </div>
              <p className="mt-2 text-sm text-zinc-500">
                Last updated {new Date(data.timestamp).toLocaleTimeString()}
              </p>
            </div>

            <div className="space-y-2">
              {data.platforms.map((p) => (
                <div key={p.key} className="flex items-center justify-between rounded-lg border border-white/5 bg-zinc-900/50 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className={`h-2 w-2 rounded-full ${statusColors[p.status]}`} />
                    <span className="text-sm font-medium">{p.label}</span>
                  </div>
                  <span className="text-xs text-zinc-500">{statusLabels[p.status]}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
