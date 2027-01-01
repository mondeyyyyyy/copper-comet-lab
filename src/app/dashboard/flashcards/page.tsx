"use client";

import { useState } from "react";

interface Card {
  front: string;
  back: string;
  difficulty: string;
}

export default function FlashcardsPage() {
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("GCSE");
  const [cards, setCards] = useState<Card[]>([]);
  const [current, setCurrent] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    const res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, topic, level, count: 10 }),
    });
    const data = await res.json();
    setCards(data.cards ?? []);
    setCurrent(0);
    setFlipped(false);
    setLoading(false);
  };

  const next = () => {
    setFlipped(false);
    setCurrent((c) => Math.min(c + 1, cards.length - 1));
  };

  const prev = () => {
    setFlipped(false);
    setCurrent((c) => Math.max(c - 1, 0));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold uppercase tracking-tight">FLASHCARDS</h1>
      <p className="text-sm opacity-60">ai-generated revision cards — pick a subject and topic</p>

      {cards.length === 0 && (
        <div className="border-2 border-current p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <input type="text" placeholder="subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
            <input type="text" placeholder="topic" value={topic} onChange={(e) => setTopic(e.target.value)} className="border-2 border-current p-2 bg-transparent font-mono text-sm" />
            <select value={level} onChange={(e) => setLevel(e.target.value)} className="border-2 border-current p-2 bg-transparent font-mono text-sm">
              <option value="GCSE">GCSE</option>
              <option value="ALEVEL">A-Level</option>
              <option value="KS3">KS3</option>
            </select>
          </div>
          <button onClick={generate} disabled={!subject || !topic || loading} className="border-2 border-current px-6 py-2 font-mono text-sm uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors disabled:opacity-30">
            {loading ? "generating..." : "generate cards"}
          </button>
        </div>
      )}

      {cards.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-sm font-mono opacity-60">
            <span>{subject} — {topic}</span>
            <span>{current + 1} / {cards.length}</span>
          </div>

          <button onClick={() => setFlipped(!flipped)} className="w-full border-2 border-current p-8 min-h-[200px] flex items-center justify-center text-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
            <div>
              <p className="text-xs font-mono uppercase opacity-40 mb-3">{flipped ? "answer" : "question"}</p>
              <p className="text-lg">{flipped ? cards[current].back : cards[current].front}</p>
              <p className="text-xs font-mono mt-4 opacity-30">{cards[current].difficulty}</p>
            </div>
          </button>

          <div className="flex gap-3">
            <button onClick={prev} disabled={current === 0} className="border-2 border-current px-4 py-2 font-mono text-sm uppercase disabled:opacity-20">prev</button>
            <button onClick={() => setFlipped(!flipped)} className="flex-1 border-2 border-current px-4 py-2 font-mono text-sm uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition-colors">
              {flipped ? "hide answer" : "show answer"}
            </button>
            <button onClick={next} disabled={current === cards.length - 1} className="border-2 border-current px-4 py-2 font-mono text-sm uppercase disabled:opacity-20">next</button>
          </div>

          <button onClick={() => { setCards([]); setCurrent(0); setFlipped(false); }} className="text-sm font-mono opacity-40 hover:opacity-100">
            new deck
          </button>
        </div>
      )}
    </div>
  );
}
