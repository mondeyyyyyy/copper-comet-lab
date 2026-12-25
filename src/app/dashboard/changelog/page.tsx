"use client";

import { useEffect, useState } from "react";

interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export default function ChangelogPage() {
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);

  useEffect(() => {
    fetch("/api/changelog").then((r) => r.json()).then(setEntries);
  }, []);

  return (
    <div className="p-6">
      <h1 className="mb-6 text-2xl font-bold">What&apos;s New</h1>
      <div className="space-y-6">
        {entries.map((entry) => (
          <div key={entry.version} className="rounded-xl border border-white/5 bg-zinc-900/50 p-6">
            <div className="mb-3 flex items-center gap-3">
              <span className="rounded-md bg-indigo-500/20 px-2.5 py-0.5 text-xs font-semibold text-indigo-400">
                v{entry.version}
              </span>
              <span className="text-sm text-zinc-500">{entry.date}</span>
            </div>
            <h3 className="mb-3 text-lg font-semibold">{entry.title}</h3>
            <ul className="space-y-1.5">
              {entry.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-zinc-400">
                  <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-indigo-500" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
