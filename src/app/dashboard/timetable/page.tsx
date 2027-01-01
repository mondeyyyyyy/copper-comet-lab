"use client";

import { useEffect, useState } from "react";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];

interface Entry {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string | null;
  subject: string;
  teacher: string | null;
  room: string | null;
}

export default function TimetablePage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ dayOfWeek: 0, startTime: "09:00", endTime: "", subject: "", teacher: "", room: "" });

  useEffect(() => {
    fetch("/api/timetable").then((r) => r.json()).then((d) => setEntries(d.entries ?? []));
  }, []);

  const add = async () => {
    const res = await fetch("/api/timetable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      const { entry } = await res.json();
      setEntries((p) => [...p, entry]);
      setAdding(false);
      setForm({ dayOfWeek: 0, startTime: "09:00", endTime: "", subject: "", teacher: "", room: "" });
    }
  };

  const remove = async (id: string) => {
    await fetch("/api/timetable", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setEntries((p) => p.filter((e) => e.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold uppercase tracking-tight">TIMETABLE</h1>
        <button onClick={() => setAdding(!adding)} className="border-2 border-current px-4 py-2 text-sm font-mono uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors">
          {adding ? "cancel" : "+ add lesson"}
        </button>
      </div>

      <p className="text-sm opacity-60">your school timetable — we use this to know what&apos;s coming up</p>

      {adding && (
        <div className="border-2 border-current p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <select value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })} className="border-2 border-current p-2 bg-transparent font-mono text-sm">
              {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
            <input type="text" placeholder="subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
            <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
            <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
            <input type="text" placeholder="teacher (optional)" value={form.teacher} onChange={(e) => setForm({ ...form, teacher: e.target.value })} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
            <input type="text" placeholder="room (optional)" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
          </div>
          <button onClick={add} disabled={!form.subject} className="border-2 border-current px-4 py-2 text-sm font-mono uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors disabled:opacity-30">
            save
          </button>
        </div>
      )}

      <div className="grid gap-4">
        {DAYS.map((day, di) => {
          const dayEntries = entries.filter((e) => e.dayOfWeek === di);
          if (dayEntries.length === 0) return null;
          return (
            <div key={day} className="border-2 border-current">
              <div className="bg-black text-white dark:bg-white dark:text-black px-4 py-2 font-mono text-sm uppercase">{day}</div>
              <div className="divide-y-2 divide-current">
                {dayEntries.map((e) => (
                  <div key={e.id} className="px-4 py-3 flex items-center justify-between">
                    <div>
                      <span className="font-mono text-sm opacity-60">{e.startTime}{e.endTime ? `–${e.endTime}` : ""}</span>
                      <span className="ml-3 font-bold">{e.subject}</span>
                      {e.teacher && <span className="ml-2 text-sm opacity-60">({e.teacher})</span>}
                      {e.room && <span className="ml-2 text-sm opacity-40">{e.room}</span>}
                    </div>
                    <button onClick={() => remove(e.id)} className="text-sm opacity-40 hover:opacity-100">x</button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {entries.length === 0 && !adding && (
        <div className="border-2 border-dashed border-current p-8 text-center opacity-40">
          <p className="font-mono">no lessons added yet</p>
          <p className="text-sm mt-1">add your timetable so we can keep track of deadlines</p>
        </div>
      )}
    </div>
  );
}
