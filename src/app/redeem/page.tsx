"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RedeemPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    const res = await fetch("/api/codes/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code.trim() }),
    });

    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(data.error || "Failed to redeem code");
      return;
    }

    const expiry = new Date(data.expiresAt).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    setSuccess(`${data.tier} tier activated until ${expiry}`);

    setTimeout(() => {
      router.push("/dashboard");
      router.refresh();
    }, 2000);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Contrail</h1>
          <p className="mt-1 font-mono text-xs text-muted-foreground">Redeem an access code</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="border-2 border-destructive p-3 font-mono text-sm text-destructive">
              {error}
            </div>
          )}

          {success && (
            <div className="border-2 border-green-800 p-3 font-mono text-sm text-green-800">
              {success}
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="code" className="font-mono text-xs font-bold uppercase tracking-wide">
              Access code
            </label>
            <input
              id="code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              required
              className="flex h-10 w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background"
              placeholder="XXXXXXXXXXXX"
              maxLength={12}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full border-2 border-foreground bg-foreground px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
          >
            {loading ? "Redeeming..." : "Redeem code"}
          </button>
        </form>

        <button
          onClick={() => router.push("/dashboard")}
          className="block w-full text-center font-mono text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          Back to dashboard
        </button>
      </div>
    </div>
  );
}
