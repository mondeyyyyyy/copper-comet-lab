"use client";

import { useEffect, useState } from "react";

export function UsageMeter() {
  const [usage, setUsage] = useState<{ used: number; limit: number; tier: string } | null>(null);

  useEffect(() => {
    fetch("/api/usage")
      .then((r) => r.json())
      .then(setUsage)
      .catch(() => {});
  }, []);

  if (!usage) return null;

  const pct = usage.limit > 0 ? Math.round((usage.used / usage.limit) * 100) : 0;
  const isLow = pct >= 80;

  return (
    <div className="border-2 border-foreground bg-background p-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs font-bold uppercase tracking-widest">
          Today&apos;s usage
        </span>
        <span className={`font-mono text-xs font-bold ${isLow ? "text-red-700 dark:text-red-400" : ""}`}>
          {usage.used}/{usage.limit}
        </span>
      </div>
      <div className="mt-2 h-2 w-full border border-foreground/30 bg-background">
        <div
          className={`h-full transition-all ${isLow ? "bg-red-700 dark:bg-red-400" : "bg-foreground"}`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>
      {usage.tier === "STARTER" && (
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          upgrade to plus for more
        </p>
      )}
    </div>
  );
}
