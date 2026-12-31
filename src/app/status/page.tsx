"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TrailMark } from "@/components/logo";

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

const statusIndicators: Record<string, string> = {
  operational: "bg-green-800",
  degraded: "bg-yellow-800",
  down: "bg-red-800",
  unknown: "bg-muted-foreground",
};

const statusLabels: Record<string, string> = {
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
    <div className="min-h-screen bg-background">
      <nav className="border-b-2 border-foreground">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <TrailMark size={22} />
            <span className="font-mono text-sm font-bold uppercase tracking-wide">Contrail</span>
          </Link>
          <span className="font-mono text-xs text-muted-foreground">SYSTEM STATUS</span>
        </div>
      </nav>

      <div className="mx-auto max-w-3xl px-6 py-12">
        {!data ? (
          <p className="font-mono text-sm text-muted-foreground">Loading...</p>
        ) : (
          <>
            <div className={`mb-8 border-2 p-6 ${
              data.overall === "operational" ? "border-green-800" :
              data.overall === "degraded" ? "border-yellow-800" :
              "border-red-800"
            }`}>
              <div className="flex items-center gap-3">
                <div className={`h-2 w-2 ${statusIndicators[data.overall] ?? statusIndicators.unknown}`} />
                <h1 className="font-mono text-lg font-bold uppercase tracking-wide">
                  {data.overall === "operational" ? "All Systems Operational" :
                   data.overall === "degraded" ? "Some Systems Degraded" :
                   "System Issues Detected"}
                </h1>
              </div>
              <p className="mt-2 font-mono text-xs text-muted-foreground">
                Last updated {new Date(data.timestamp).toLocaleTimeString()}
              </p>
            </div>

            <div className="space-y-2">
              {data.platforms.map((p) => (
                <div key={p.key} className="flex items-center justify-between border-2 border-border px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className={`h-2 w-2 ${statusIndicators[p.status]}`} />
                    <span className="font-mono text-sm font-bold">{p.label}</span>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">{statusLabels[p.status]}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
