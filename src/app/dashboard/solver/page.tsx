"use client";

import { useEffect, useRef, useState } from "react";

interface Message {
  id: string;
  role: string;
  content: string;
  imageUrl: string | null;
  createdAt: string;
}

interface ChatPreview {
  id: string;
  preview: string;
  createdAt: string;
}

export default function SolverPage() {
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/solver").then((r) => r.json()).then(setChats);
  }, []);

  useEffect(() => {
    if (activeChatId) {
      fetch(`/api/solver/${activeChatId}`).then((r) => r.json()).then(setMessages);
    }
  }, [activeChatId]);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function newChat() {
    const res = await fetch("/api/solver", { method: "POST" });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error ?? "Failed to create chat");
      return;
    }
    const { id } = await res.json();
    setActiveChatId(id);
    setMessages([]);
    setChats((prev) => [{ id, preview: "New chat", createdAt: new Date().toISOString() }, ...prev]);
  }

  async function send() {
    if ((!input.trim() && !imageUrl) || !activeChatId || sending) return;
    setSending(true);

    const userMsg: Message = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: input || "Solve this question.",
      imageUrl: imageUrl || null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setImageUrl("");

    try {
      const res = await fetch(`/api/solver/${activeChatId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: userMsg.content, imageUrl: userMsg.imageUrl }),
      });

      if (!res.ok) {
        const err = await res.json();
        setMessages((prev) => [...prev, { id: `err-${Date.now()}`, role: "assistant", content: err.error ?? "Error", imageUrl: null, createdAt: new Date().toISOString() }]);
      } else {
        const msg = await res.json();
        setMessages((prev) => [...prev, msg]);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[calc(100vh-64px)]">
      {/* Sidebar */}
      <div className="w-64 flex-shrink-0 border-r border-white/5 bg-zinc-900/30 p-3">
        <button
          onClick={newChat}
          className="mb-3 w-full rounded-lg bg-indigo-500 py-2 text-sm font-medium text-white hover:bg-indigo-400"
        >
          New Chat
        </button>
        <div className="space-y-1">
          {chats.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveChatId(c.id)}
              className={`w-full truncate rounded-lg px-3 py-2 text-left text-sm transition ${
                activeChatId === c.id ? "bg-indigo-500/20 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              {c.preview}
            </button>
          ))}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex flex-1 flex-col">
        {!activeChatId ? (
          <div className="flex flex-1 items-center justify-center text-zinc-600">
            <div className="text-center">
              <p className="text-lg font-medium">AI Solver</p>
              <p className="mt-1 text-sm">Upload a photo or type a question</p>
              <button
                onClick={newChat}
                className="mt-4 rounded-lg bg-indigo-500 px-6 py-2 text-sm font-medium text-white hover:bg-indigo-400"
              >
                Start Chat
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-xl px-4 py-3 ${
                    m.role === "user" ? "bg-indigo-500 text-white" : "bg-zinc-800 text-zinc-200"
                  }`}>
                    {m.imageUrl && (
                      <div className="mb-2 overflow-hidden rounded-lg">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.imageUrl} alt="Uploaded" className="max-h-64 max-w-full" />
                      </div>
                    )}
                    <p className="whitespace-pre-wrap text-sm">{m.content}</p>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-xl bg-zinc-800 px-4 py-3">
                    <p className="text-sm text-zinc-400">Thinking...</p>
                  </div>
                </div>
              )}
              <div ref={messagesEnd} />
            </div>

            {/* Input */}
            <div className="border-t border-white/5 p-4">
              {imageUrl && (
                <div className="mb-2 flex items-center gap-2 rounded-lg bg-zinc-800 px-3 py-2 text-sm">
                  <span className="text-zinc-400">Image attached</span>
                  <button onClick={() => setImageUrl("")} className="text-red-400 hover:text-red-300">Remove</button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Paste image URL or ask a question..."
                  value={input}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.match(/^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)/i)) {
                      setImageUrl(val);
                      setInput("");
                    } else {
                      setInput(val);
                    }
                  }}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
                  className="flex-1 rounded-lg border border-white/10 bg-zinc-800 px-4 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
                <button
                  onClick={send}
                  disabled={sending || (!input.trim() && !imageUrl)}
                  className="rounded-lg bg-indigo-500 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-400 disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
