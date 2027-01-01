"use client";

import { useEffect, useState } from "react";
import { isExamSeason } from "@/lib/exam-season";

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
  PENDING: "border-yellow-800 text-yellow-800",
  CONFIRMED: "border-green-800 text-green-800",
  REJECTED: "border-red-800 text-red-800",
  EXPIRED: "border-muted-foreground text-muted-foreground",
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
    <div className="space-y-6">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-wide">Payments</h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">Select a plan and pay via bank transfer</p>
      </div>

      {!pending && !instructions && (
        <div className="grid gap-4 sm:grid-cols-3">
          {Object.entries(TIER_INFO)
            .filter(([key]) => key !== "EXAM_PASS" || isExamSeason())
            .map(([key, info]) => (
            <button
              key={key}
              onClick={() => setSelectedTier(key)}
              className={`border-2 p-5 text-left transition ${
                selectedTier === key
                  ? "border-foreground bg-foreground/5"
                  : "border-border hover:border-foreground"
              }`}
            >
              <p className="font-mono text-sm font-bold uppercase">{info.name}</p>
              <p className="mt-1 font-mono text-xl font-bold">{info.price}</p>
              <p className="mt-2 font-mono text-xs text-muted-foreground">{info.desc}</p>
            </button>
          ))}
        </div>
      )}

      {selectedTier && !pending && (
        <button
          onClick={() => requestPayment(selectedTier)}
          disabled={loading}
          className="border-2 border-foreground bg-foreground px-6 py-2.5 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
        >
          {loading ? "Creating..." : `Get payment details for ${TIER_INFO[selectedTier].name}`}
        </button>
      )}

      {(instructions || pending) && (
        <div className="border-2 border-yellow-800 p-6">
          <h2 className="mb-4 font-mono text-sm font-bold uppercase tracking-wide">Payment Instructions</h2>
          <div className="space-y-3 font-mono text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-bold">£{instructions?.amount?.replace("£", "") ?? pending?.amount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Reference</span>
              <span className="font-bold">{instructions?.reference ?? pending?.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Expires</span>
              <span>{instructions?.expiresIn ?? "48 hours"}</span>
            </div>
          </div>
          <div className="mt-4 border-2 border-border p-4 font-mono text-xs text-muted-foreground">
            <p className="mb-2 font-bold uppercase text-foreground">How to pay:</p>
            <ol className="list-inside list-decimal space-y-1">
              <li>Open your banking app</li>
              <li>Send the exact amount shown above</li>
              <li>Use the reference code <strong className="text-foreground">{instructions?.reference ?? pending?.reference}</strong> as the payment reference</li>
              <li>Your account will be activated once we confirm the payment</li>
            </ol>
          </div>
        </div>
      )}

      {payments.length > 0 && (
        <>
          <h2 className="font-mono text-sm font-bold uppercase tracking-wide">Payment History</h2>
          <div className="space-y-2">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-2 border-border p-4">
                <div>
                  <p className="font-mono text-sm font-bold">
                    {TIER_INFO[p.tier]?.name ?? p.tier} — £{p.amount}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    Ref: {p.reference} / {new Date(p.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span className={`border px-3 py-1 font-mono text-xs font-bold ${STATUS_STYLES[p.status] ?? ""}`}>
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
