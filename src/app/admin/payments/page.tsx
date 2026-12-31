"use client";

import { useEffect, useState } from "react";

interface Payment {
  id: string;
  reference: string;
  tier: string;
  amount: number;
  status: string;
  expiresAt: string;
  createdAt: string;
  user: { id: string; name: string | null; email: string; tier: string };
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-500/20 text-amber-400",
  CONFIRMED: "bg-emerald-500/20 text-emerald-400",
  REJECTED: "bg-red-500/20 text-red-400",
  EXPIRED: "bg-zinc-500/20 text-zinc-400",
};

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filter, setFilter] = useState<string>("PENDING");
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/admin/payments?status=${filter}`).then((r) => r.json()).then((d) => setPayments(d.payments ?? []));
  }, [filter]);

  async function handleAction(id: string, action: "confirm" | "reject") {
    setActing(id);
    const res = await fetch(`/api/payments/${id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (data.success) {
      setPayments((prev) => prev.filter((p) => p.id !== id));
    }
    setActing(null);
  }

  return (
    <div className="p-6">
      <h1 className="mb-2 text-2xl font-bold">Payment Management</h1>
      <p className="mb-6 text-sm text-zinc-500">Confirm or reject customer payments</p>

      <div className="mb-6 flex gap-2">
        {["PENDING", "CONFIRMED", "REJECTED", "EXPIRED"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === s ? "bg-indigo-600 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {payments.length === 0 ? (
        <p className="text-sm text-zinc-500">No {filter.toLowerCase()} payments</p>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <div key={p.id} className="rounded-xl border border-white/5 bg-zinc-900/50 p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium text-white">
                    {p.user.name ?? p.user.email}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {p.user.email} · Current tier: {p.user.tier}
                  </p>
                  <div className="mt-3 flex gap-4 text-sm">
                    <span className="text-zinc-400">Ref: <span className="font-mono text-indigo-400">{p.reference}</span></span>
                    <span className="text-zinc-400">Amount: <span className="text-white font-semibold">£{p.amount}</span></span>
                    <span className="text-zinc-400">Tier: <span className="text-white">{p.tier}</span></span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-600">
                    Created: {new Date(p.createdAt).toLocaleString()} · Expires: {new Date(p.expiresAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLES[p.status]}`}>
                    {p.status}
                  </span>
                  {p.status === "PENDING" && (
                    <>
                      <button
                        onClick={() => handleAction(p.id, "confirm")}
                        disabled={acting === p.id}
                        className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => handleAction(p.id, "reject")}
                        disabled={acting === p.id}
                        className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-red-500 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
