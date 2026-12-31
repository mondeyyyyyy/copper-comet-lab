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
    <div className="space-y-6">
      <h1 className="font-mono text-xl font-bold uppercase tracking-wide">What&apos;s New</h1>
      <div className="space-y-4">
        {entries.map((entry) => (
          <div key={entry.version} className="border-2 border-border p-6">
            <div className="mb-3 flex items-center gap-3">
              <span className="border-2 border-foreground px-2.5 py-0.5 font-mono text-xs font-bold">
                v{entry.version}
              </span>
              <span className="font-mono text-xs text-muted-foreground">{entry.date}</span>
            </div>
            <h3 className="mb-3 font-mono text-sm font-bold uppercase">{entry.title}</h3>
            <ul className="space-y-1.5">
              {entry.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 font-mono text-sm text-muted-foreground">
                  <span className="mt-2 h-1 w-1 flex-shrink-0 bg-foreground" />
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
