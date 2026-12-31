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
  const inputClass = "w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Homework Calendar</h1>
        <div className="flex items-center gap-3">
          {icalUrl && (
            <button
              onClick={() => navigator.clipboard.writeText(icalUrl)}
              className="border-2 border-foreground px-3 py-2 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
            >
              Copy iCal URL
            </button>
          )}
          <button
            onClick={() => setAdding(true)}
            className="border-2 border-foreground bg-foreground px-4 py-2 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
          >
            Add Event
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <button
          onClick={() => setCurrentDate(new Date(year, month - 1, 1))}
          className="border-2 border-foreground px-3 py-1.5 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
        >
          Prev
        </button>
        <h2 className="font-mono text-lg font-bold uppercase tracking-wide">{MONTHS[month]} {year}</h2>
        <button
          onClick={() => setCurrentDate(new Date(year, month + 1, 1))}
          className="border-2 border-foreground px-3 py-1.5 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
        >
          Next
        </button>
      </div>

      <div className="grid grid-cols-7 border-2 border-foreground">
        {DAYS.map((d) => (
          <div key={d} className="border-b-2 border-r border-foreground bg-foreground/5 p-2 text-center font-mono text-xs font-bold uppercase tracking-wide last:border-r-0">
            {d}
          </div>
        ))}
        {Array.from({ length: firstDay }).map((_, i) => (
          <div key={`empty-${i}`} className="min-h-[80px] border-b border-r border-border p-2 last:border-r-0" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dayEvents = getEventsForDay(day);
          const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
          return (
            <div
              key={day}
              className={`min-h-[80px] border-b border-r border-border p-2 last:border-r-0 ${isToday ? "bg-foreground/5" : ""}`}
            >
              <span className={`font-mono text-xs ${isToday ? "font-bold" : "text-muted-foreground"}`}>{day}</span>
              <div className="mt-1 space-y-0.5">
                {dayEvents.slice(0, 3).map((e) => (
                  <div key={e.id} className="truncate border border-foreground/20 px-1 py-0.5 font-mono text-[10px] font-bold">
                    {e.title}
                  </div>
                ))}
                {dayEvents.length > 3 && (
                  <span className="font-mono text-[10px] text-muted-foreground">+{dayEvents.length - 3} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <h3 className="mb-3 font-mono text-sm font-bold uppercase tracking-wide">Upcoming</h3>
        <div className="space-y-2">
          {events
            .filter((e) => new Date(e.dueDate) >= new Date())
            .slice(0, 10)
            .map((e) => (
              <div key={e.id} className="flex items-center justify-between border-2 border-border px-4 py-3">
                <div>
                  <p className="font-mono text-sm font-bold">{e.title}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {new Date(e.dueDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                    {e.platform && ` / ${e.platform}`}
                  </p>
                </div>
                <span className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  e.source === "MANUAL" ? "border-muted-foreground text-muted-foreground" :
                  e.source === "PLATFORM" ? "border-foreground text-foreground" :
                  "border-foreground/50 text-foreground/70"
                }`}>
                  {e.source}
                </span>
              </div>
            ))}
        </div>
      </div>

      {adding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40">
          <div className="w-full max-w-sm border-2 border-foreground bg-background p-6">
            <h3 className="mb-4 font-mono text-lg font-bold uppercase tracking-wide">Add Event</h3>
            <div className="space-y-3">
              <input type="text" placeholder="Event title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className={inputClass} />
              <input type="datetime-local" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={inputClass} />
            </div>
            <div className="mt-4 flex gap-3">
              <button onClick={() => setAdding(false)} className="flex-1 border-2 border-foreground py-2 font-mono text-xs uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background">
                Cancel
              </button>
              <button onClick={addEvent} className="flex-1 border-2 border-foreground bg-foreground py-2 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground">
                Add
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
