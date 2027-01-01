"use client";

import { useState } from "react";

export function EmergencyStop() {
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const handleStop = async () => {
    if (!confirming) {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 3000);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/jobs/emergency-stop", { method: "POST" });
      const data = await res.json();
      setResult(`stopped ${data.stopped ?? 0} jobs`);
      setConfirming(false);
    } catch {
      setResult("failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleStop}
      disabled={loading}
      className={`flex items-center justify-center border-2 px-4 py-3 font-mono text-sm font-bold uppercase tracking-wide transition-colors ${
        confirming
          ? "border-red-700 bg-red-700 text-white"
          : "border-foreground bg-background hover:bg-foreground hover:text-background"
      }`}
    >
      {loading ? "STOPPING..." : confirming ? "CONFIRM STOP" : result ?? "EMERGENCY STOP"}
    </button>
  );
}
