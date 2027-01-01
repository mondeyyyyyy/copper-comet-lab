"use client";

import { useState } from "react";
import Link from "next/link";

export default function ResetPage() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const urlToken = params?.get("token");

  if (urlToken && step === "request") {
    setStep("reset");
    setToken(urlToken);
  }

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setLoading(false);
    if (res.ok) setStep("done");
    else setError("something went wrong, try again");
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) { setError("password must be at least 8 characters"); return; }
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, newPassword }),
    });
    setLoading(false);
    if (res.ok) setStep("done");
    else {
      const data = await res.json();
      setError(data.error || "link expired or already used");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f0ede6] dark:bg-[#0f0f0f] px-4">
      <div className="w-full max-w-sm border-2 border-[#1a1a1a] dark:border-[#3a3a3a] bg-background p-8">
        <h1 className="mb-6 font-mono text-xl font-bold uppercase tracking-wide">
          {step === "reset" ? "New password" : step === "done" ? "Sorted" : "Reset password"}
        </h1>

        {step === "done" && (
          <div>
            <p className="mb-4 text-sm text-muted-foreground">
              {token ? "password updated. you can log in now." : "if that email exists, you'll get a reset link. check your dms."}
            </p>
            <Link href="/login" className="block w-full border-2 border-foreground bg-foreground px-4 py-2.5 text-center font-mono text-sm font-bold uppercase tracking-wide text-background transition hover:bg-foreground/90">
              Log in
            </Link>
          </div>
        )}

        {step === "request" && (
          <form onSubmit={handleRequest} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              enter your email and we&apos;ll send a reset link
            </p>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email"
              required
              className="w-full border-2 border-foreground/30 bg-transparent px-3 py-2 font-mono text-sm focus:border-foreground focus:outline-none"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full border-2 border-foreground bg-foreground px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-wide text-background transition hover:bg-foreground/90 disabled:opacity-50"
            >
              {loading ? "sending..." : "send reset link"}
            </button>
            <Link href="/login" className="block text-center font-mono text-xs text-muted-foreground hover:text-foreground">
              back to login
            </Link>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={handleReset} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              pick a new password
            </p>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="new password (min 8 chars)"
              required
              minLength={8}
              className="w-full border-2 border-foreground/30 bg-transparent px-3 py-2 font-mono text-sm focus:border-foreground focus:outline-none"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full border-2 border-foreground bg-foreground px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-wide text-background transition hover:bg-foreground/90 disabled:opacity-50"
            >
              {loading ? "updating..." : "set new password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
