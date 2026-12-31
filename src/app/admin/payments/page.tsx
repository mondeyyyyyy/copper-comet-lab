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

const STATUS_BORDER: Record<string, string> = {
  PENDING: "border-amber-900 dark:border-amber-500 text-amber-900 dark:text-amber-400",
  CONFIRMED: "border-green-900 dark:border-green-500 text-green-900 dark:text-green-400",
  REJECTED: "border-red-900 dark:border-red-500 text-red-900 dark:text-red-400",
  EXPIRED: "border-border text-muted-foreground",
};

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filter, setFilter] = useState("PENDING");
  const [acting, setActing] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/admin/payments?status=${filter}`)
      .then((r) => r.json())
      .then((d) => setPayments(d.payments ?? []));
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
    <div className="space-y-6">
      <h1 className="font-mono text-lg font-bold uppercase tracking-wide">Payments</h1>

      <div className="flex gap-2">
        {["PENDING", "CONFIRMED", "REJECTED", "EXPIRED"].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`border-2 px-3 py-1.5 font-mono text-xs font-bold uppercase transition-colors ${
              filter === s
                ? "border-foreground bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {payments.length === 0 ? (
        <div className="border-2 border-border p-6 text-center font-mono text-xs text-muted-foreground uppercase">
          No {filter.toLowerCase()} payments
        </div>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <div key={p.id} className="border-2 border-border p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-mono text-xs font-bold">{p.user.name ?? p.user.email}</div>
                  <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                    {p.user.email} · Current: {p.user.tier}
                  </div>
                  <div className="mt-2 flex gap-4 font-mono text-xs">
                    <span className="text-muted-foreground">
                      Ref: <span className="font-bold">{p.reference}</span>
                    </span>
                    <span className="text-muted-foreground">
                      Amount: <span className="font-bold">£{p.amount}</span>
                    </span>
                    <span className="text-muted-foreground">
                      Tier: <span className="font-bold">{p.tier}</span>
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                    Created: {new Date(p.createdAt).toLocaleString("en-GB")} · Expires: {new Date(p.expiresAt).toLocaleString("en-GB")}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`border-2 px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${STATUS_BORDER[p.status] ?? "border-border text-muted-foreground"}`}>
                    {p.status}
                  </span>
                  {p.status === "PENDING" && (
                    <>
                      <button
                        onClick={() => handleAction(p.id, "confirm")}
                        disabled={acting === p.id}
                        className="border-2 border-green-900 dark:border-green-500 px-3 py-1 font-mono text-[10px] font-bold uppercase text-green-900 dark:text-green-400 hover:bg-green-900/10 disabled:opacity-50 transition-colors"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => handleAction(p.id, "reject")}
                        disabled={acting === p.id}
                        className="border-2 border-red-900 dark:border-red-500 px-3 py-1 font-mono text-[10px] font-bold uppercase text-red-900 dark:text-red-400 hover:bg-red-900/10 disabled:opacity-50 transition-colors"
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
