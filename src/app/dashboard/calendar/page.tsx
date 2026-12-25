"use client";

import { useEffect, useState } from "react";

interface CalendarEvent {
  id: string;
  title: string;
  source: string;
  dueDate: string;
  platform: string | null;
  color: string | null;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState("");
  const [icalUrl, setIcalUrl] = useState("");

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  useEffect(() => {
    const start = new Date(year, month, 1).toISOString();
    const end = new Date(year, month + 1, 0).toISOString();
    fetch(`/api/calendar?start=${start}&end=${end}`)
      .then((r) => r.json())
      .then(setEvents);
  }, [year, month]);

  useEffect(() => {
    fetch("/api/user").then((r) => r.json()).then((u) => {
      if (u?.referralCode) {
        setIcalUrl(`${window.location.origin}/api/calendar/ical?token=${u.referralCode}`);
      }
    });
  }, []);

  function getEventsForDay(day: number) {
    return events.filter((e) => {
      const d = new Date(e.dueDate);
      return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
    });
  }

  async function addEvent() {
    if (!newTitle || !newDate) return;
    const res = await fetch("/api/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle, dueDate: newDate }),
    });
    if (res.ok) {
      const event = await res.json();
      setEvents((prev) => [...prev, event]);
      setNewTitle("");
      setNewDate("");
      setAdding(false);
    }
  }

  const today = new Date();

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Homework Calendar</h1>
        <div className="flex items-center gap-3">
          {icalUrl && (
            <button
              onClick={() => navigator.clipboard.writeText(icalUrl)}
              className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-400 transition hover:text-white"
            >
              Copy iCal URL
            </button>
          )}
          <button
            onClick={() => setAdding(true)}
            className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
          >
            Add Event
          </button>
        </div>
      </div>

      {/* Month nav */}
      <div className="mb-4 flex items-center justify-between">
        <button
          onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-zinc-400 hover:text-white"
        >
          Prev
        </button>
        <h2 className="text-lg font-semibold">{MONTHS[month]} {year}</h2>
        <button
          onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-zinc-400 hover:text-white"
        >
          Next
        </button>
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-px rounded-xl border border-white/5 bg-white/5 overflow-hidden">
        {DAYS.map((d) => (
          <div key={d} className="bg-zinc-900 p-2 text-center text-xs font-medium text-zinc-500">
            {d}
          </div>
        ))}
        {Array.from({ length: firstDay }).map((_, i) => (
          <div key={`empty-${i}`} className="min-h-[80px] bg-zinc-900/50 p-2" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dayEvents = getEventsForDay(day);
          const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
          return (
            <div
              key={day}
              className={`min-h-[80px] bg-zinc-900/50 p-2 ${isToday ? "ring-1 ring-inset ring-indigo-500" : ""}`}
            >
              <span className={`text-xs ${isToday ? "font-bold text-indigo-400" : "text-zinc-500"}`}>{day}</span>
              <div className="mt-1 space-y-0.5">
                {dayEvents.slice(0, 3).map((e) => (
                  <div
                    key={e.id}
                    className="truncate rounded px-1 py-0.5 text-[10px] font-medium"
                    style={{ backgroundColor: e.color ? `${e.color}20` : "rgba(99,102,241,0.15)", color: e.color ?? "#818cf8" }}
                  >
                    {e.title}
                  </div>
                ))}
                {dayEvents.length > 3 && (
                  <span className="text-[10px] text-zinc-600">+{dayEvents.length - 3} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Upcoming */}
      <div className="mt-6">
        <h3 className="mb-3 text-sm font-semibold text-zinc-400">Upcoming</h3>
        <div className="space-y-2">
          {events
            .filter((e) => new Date(e.dueDate) >= new Date())
            .slice(0, 10)
            .map((e) => (
              <div key={e.id} className="flex items-center justify-between rounded-lg border border-white/5 bg-zinc-900/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-white">{e.title}</p>
                  <p className="text-xs text-zinc-500">
                    {new Date(e.dueDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                    {e.platform && ` • ${e.platform}`}
                  </p>
                </div>
                <span className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                  e.source === "MANUAL" ? "bg-zinc-800 text-zinc-400" :
                  e.source === "PLATFORM" ? "bg-indigo-500/20 text-indigo-400" :
                  "bg-violet-500/20 text-violet-400"
                }`}>
                  {e.source}
                </span>
              </div>
            ))}
        </div>
      </div>

      {/* Add event modal */}
      {adding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="w-full max-w-sm rounded-xl border border-white/10 bg-zinc-900 p-6">
            <h3 className="mb-4 text-lg font-semibold">Add Event</h3>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Event title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
              <input
                type="datetime-local"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-zinc-800 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => setAdding(false)}
                className="flex-1 rounded-lg border border-white/10 py-2 text-sm text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={addEvent}
                className="flex-1 rounded-lg bg-indigo-500 py-2 text-sm font-medium text-white hover:bg-indigo-400"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
