"use client";

import { useEffect, useState } from "react";

interface Payment {
  id: string;
  reference: string;
  tier: string;
  amount: number;
  duration: number;
  status: string;
  expiresAt: string;
  confirmedAt: string | null;
  createdAt: string;
}

const TIER_INFO: Record<string, { name: string; price: string; desc: string }> = {
  STARTER: { name: "Starter", price: "£5/month", desc: "Classroom engine, AI Solver (10/day), Past Papers" },
  PLUS: { name: "Plus", price: "£10/month", desc: "Everything + platform automation (3/day), revision tools" },
  EXAM_PASS: { name: "Exam Pass", price: "£15 (2 months)", desc: "Full Plus features during exam season" },
};

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-500/20 text-amber-400",
  CONFIRMED: "bg-emerald-500/20 text-emerald-400",
  REJECTED: "bg-red-500/20 text-red-400",
  EXPIRED: "bg-zinc-500/20 text-zinc-400",
};

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedTier, setSelectedTier] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [instructions, setInstructions] = useState<{ amount: string; reference: string; expiresIn: string } | null>(null);

  useEffect(() => {
    fetch("/api/payments").then((r) => r.json()).then((d) => setPayments(d.payments ?? []));
  }, []);

  const pending = payments.find((p) => p.status === "PENDING");

  async function requestPayment(tier: string) {
    setLoading(true);
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier }),
    });
    const data = await res.json();
    if (data.payment) {
      setPayments((prev) => [data.payment, ...prev]);
      setInstructions(data.instructions);
    }
    setSelectedTier(null);
    setLoading(false);
  }

  return (
    <div className="p-6">
      <h1 className="mb-2 text-2xl font-bold">Payments</h1>
      <p className="mb-8 text-sm text-zinc-500">Select a plan and pay via bank transfer</p>

      {/* Tier selection */}
      {!pending && !instructions && (
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          {Object.entries(TIER_INFO).map(([key, info]) => (
            <button
              key={key}
              onClick={() => setSelectedTier(key)}
              className={`rounded-xl border p-5 text-left transition ${
                selectedTier === key
                  ? "border-indigo-500 bg-indigo-500/10"
                  : "border-white/10 bg-zinc-900/50 hover:border-white/20"
              }`}
            >
              <p className="text-lg font-semibold text-white">{info.name}</p>
              <p className="mt-1 text-xl font-bold text-indigo-400">{info.price}</p>
              <p className="mt-2 text-xs text-zinc-400">{info.desc}</p>
            </button>
          ))}
        </div>
      )}

      {selectedTier && !pending && (
        <button
          onClick={() => requestPayment(selectedTier)}
          disabled={loading}
          className="mb-8 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          {loading ? "Creating..." : `Get payment details for ${TIER_INFO[selectedTier].name}`}
        </button>
      )}

      {/* Payment instructions */}
      {(instructions || pending) && (
        <div className="mb-8 rounded-xl border border-amber-500/30 bg-amber-500/5 p-6">
          <h2 className="mb-4 text-lg font-semibold text-amber-400">Payment instructions</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-zinc-400">Amount</span>
              <span className="font-mono font-bold text-white">£{instructions?.amount?.replace("£", "") ?? pending?.amount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Reference</span>
              <span className="font-mono font-bold text-indigo-400">{instructions?.reference ?? pending?.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Expires</span>
              <span className="text-zinc-300">{instructions?.expiresIn ?? "48 hours"}</span>
            </div>
          </div>
          <div className="mt-4 rounded-lg bg-zinc-800/50 p-4 text-xs text-zinc-400">
            <p className="mb-2 font-medium text-zinc-300">How to pay:</p>
            <ol className="list-inside list-decimal space-y-1">
              <li>Open your banking app</li>
              <li>Send the exact amount shown above</li>
              <li>Use the reference code <strong className="text-indigo-400">{instructions?.reference ?? pending?.reference}</strong> as the payment reference</li>
              <li>Your account will be activated once we confirm the payment</li>
            </ol>
          </div>
        </div>
      )}

      {/* Payment history */}
      {payments.length > 0 && (
        <>
          <h2 className="mb-4 text-lg font-semibold">Payment history</h2>
          <div className="space-y-2">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl border border-white/5 bg-zinc-900/50 p-4">
                <div>
                  <p className="font-medium text-white">
                    {TIER_INFO[p.tier]?.name ?? p.tier} — £{p.amount}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Ref: {p.reference} · {new Date(p.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLES[p.status] ?? ""}`}>
                  {p.status}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
