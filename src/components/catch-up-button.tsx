"use client";

import { useState } from "react";

export function CatchUpButton() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ queued: number; message: string } | null>(null);

  const catchUp = async () => {
    setLoading(true);
    const res = await fetch("/api/catchup", { method: "POST" });
    const data = await res.json();
    setResult(data);
    setLoading(false);
  };

  if (result) {
    return (
      <div className="border-2 border-current px-4 py-3 font-mono text-sm">
        {result.queued > 0 ? `queued ${result.queued} overdue assignments` : "nothing to catch up on"}
        <button onClick={() => setResult(null)} className="ml-3 opacity-40 hover:opacity-100">dismiss</button>
      </div>
    );
  }

  return (
    <button onClick={catchUp} disabled={loading} className="border-2 border-current px-4 py-2 font-mono text-sm uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors disabled:opacity-30">
      {loading ? "checking..." : "catch up on overdue work"}
    </button>
  );
}
