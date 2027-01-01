"use client";

import { useEffect, useState } from "react";

interface Prediction {
  subject: string;
  level: string;
  predictedGrade: string;
  confidence: string;
  averagePercent: number;
  trend: string;
}

export default function GradesPage() {
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/grades/predict")
      .then((r) => r.json())
      .then((d) => setPredictions(d.predictions ?? []))
      .finally(() => setLoading(false));
  }, []);

  const trendIcon = (t: string) => (t === "improving" ? "^" : t === "declining" ? "v" : "—");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold uppercase tracking-tight">PREDICTED GRADES</h1>
      <p className="text-sm opacity-60">based on your revision scores — do more papers for better predictions</p>

      {loading && <p className="font-mono text-sm opacity-40">loading...</p>}

      {!loading && predictions.length === 0 && (
        <div className="border-2 border-dashed border-current p-8 text-center opacity-40">
          <p className="font-mono">no data yet</p>
          <p className="text-sm mt-1">do some past papers in revision mode and your grades will show up here</p>
        </div>
      )}

      {predictions.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {predictions.map((p) => (
            <div key={`${p.subject}-${p.level}`} className="border-2 border-current">
              <div className="bg-black text-white dark:bg-white dark:text-black px-4 py-2 flex items-center justify-between">
                <span className="font-mono text-sm uppercase">{p.subject}</span>
                <span className="text-xs opacity-60">{p.level}</span>
              </div>
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-4xl font-bold font-mono">{p.predictedGrade}</span>
                  <div className="text-right">
                    <p className="font-mono text-sm">{p.averagePercent}% avg</p>
                    <p className="text-xs opacity-60">{p.confidence} confidence</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm font-mono">
                  <span className="opacity-40">trend:</span>
                  <span>{trendIcon(p.trend)} {p.trend}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
