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
      <div className="w-56 flex-shrink-0 border-r-2 border-border p-3">
        <button
          onClick={newChat}
          className="mb-3 w-full border-2 border-foreground bg-foreground py-2 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
        >
          New Chat
        </button>
        <div className="space-y-1">
          {chats.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveChatId(c.id)}
              className={`w-full truncate px-3 py-2 text-left font-mono text-xs transition ${
                activeChatId === c.id
                  ? "border-2 border-foreground bg-foreground/5 font-bold"
                  : "border-2 border-transparent text-muted-foreground hover:border-border hover:text-foreground"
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
          <div className="flex flex-1 items-center justify-center">
            <div className="text-center">
              <p className="font-mono text-lg font-bold uppercase tracking-wide">AI Solver</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">Upload a photo or type a question</p>
              <button
                onClick={newChat}
                className="mt-4 border-2 border-foreground bg-foreground px-6 py-2 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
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
                  <div className={`max-w-[80%] border-2 px-4 py-3 ${
                    m.role === "user"
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-secondary"
                  }`}>
                    {m.imageUrl && (
                      <div className="mb-2 overflow-hidden border border-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.imageUrl} alt="Uploaded" className="max-h-64 max-w-full" />
                      </div>
                    )}
                    <p className="whitespace-pre-wrap font-mono text-sm">{m.content}</p>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="border-2 border-border bg-secondary px-4 py-3">
                    <p className="font-mono text-sm text-muted-foreground">Thinking...</p>
                  </div>
                </div>
              )}
              <div ref={messagesEnd} />
            </div>

            {/* Input */}
            <div className="border-t-2 border-border p-4">
              {imageUrl && (
                <div className="mb-2 flex items-center gap-2 border-2 border-border px-3 py-2 font-mono text-xs">
                  <span className="text-muted-foreground">Image attached</span>
                  <button onClick={() => setImageUrl("")} className="font-bold text-destructive hover:underline">Remove</button>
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
                  className="flex-1 border-2 border-foreground bg-background px-4 py-2.5 font-mono text-sm outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background"
                />
                <button
                  onClick={send}
                  disabled={sending || (!input.trim() && !imageUrl)}
                  className="border-2 border-foreground bg-foreground px-6 py-2.5 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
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
