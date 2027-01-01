"use client";

import { useEffect, useState } from "react";

interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: string;
}

export function AnnouncementBanner() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/announcements").then((r) => r.json()).then((d) => setAnnouncements(d.announcements ?? []));
  }, []);

  const visible = announcements.filter((a) => !dismissed.includes(a.id));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      {visible.map((a) => (
        <div key={a.id} className={`border-2 border-current px-4 py-3 flex items-start justify-between ${a.severity === "warning" ? "bg-yellow-100 dark:bg-yellow-900/20" : a.severity === "error" ? "bg-red-100 dark:bg-red-900/20" : ""}`}>
          <div>
            <p className="font-mono text-sm font-bold uppercase">{a.title}</p>
            <p className="text-sm mt-0.5">{a.body}</p>
          </div>
          <button onClick={() => setDismissed((s) => [...s, a.id])} className="text-sm opacity-40 hover:opacity-100 ml-4">x</button>
        </div>
      ))}
    </div>
  );
}
