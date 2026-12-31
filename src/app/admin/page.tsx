"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";

interface Stats {
  totalUsers: number;
  activeUsers: number;
  totalJobs: number;
  activeSchedules: number;
  mrr: number;
  churnPct: number;
  tiers: Record<string, number>;
}

interface CapacityData {
  jobsToday: number;
  jobCap: number;
  accountSlots: { used: number; total: number };
  scheduleSlots: { used: number; total: number };
}

interface Payment {
  id: string;
  reference: string;
  tier: string;
  amount: number;
  status: string;
  createdAt: string;
  user: { id: string; name: string | null; email: string; tier: string };
}

interface RecentJob {
  id: string;
  status: string;
  createdAt: string;
  user: { email: string; name: string | null };
  account: { platform: string };
}

const TIER_PRICES: Record<string, number> = { STARTER: 5, PLUS: 10, EXAM_PASS: 15 };

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [capacity, setCapacity] = useState<CapacityData | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [recentJobs, setRecentJobs] = useState<RecentJob[]>([]);
  const [codeCount, setCodeCount] = useState(1);
  const [codeTier, setCodeTier] = useState("STARTER");
  const [generating, setGenerating] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);
  const [announceText, setAnnounceText] = useState("");
  const [announcing, setAnnouncing] = useState(false);
  const [impersonateEmail, setImpersonateEmail] = useState("");
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [analyticsRes, statusRes, paymentsRes, jobsRes] = await Promise.all([
      fetch("/api/admin/analytics"),
      fetch("/api/admin/senai-status"),
      fetch("/api/admin/payments?status=PENDING&limit=5"),
      fetch("/api/stats"),
    ]);

    const analytics = await analyticsRes.json();
    const status = await statusRes.json();
    const pay = await paymentsRes.json();
    const jobs = await jobsRes.json();

    const tiers = analytics.tiers ?? {};
    const activeCount = Object.entries(tiers)
      .filter(([t]) => t !== "EXPIRED" && t !== "TRIAL")
      .reduce((s, [, c]) => s + (c as number), 0);
    const mrr = Object.entries(tiers).reduce(
      (s, [t, c]) => s + (TIER_PRICES[t] ?? 0) * (c as number),
      0
    );

    setStats({
      totalUsers: analytics.totalUsers ?? 0,
      activeUsers: activeCount,
      totalJobs: analytics.totalJobs ?? 0,
      activeSchedules: analytics.activeSchedules ?? 0,
      mrr,
      churnPct: analytics.churnPct ?? 0,
      tiers,
    });

    setCapacity({
      jobsToday: status.jobsToday ?? 0,
      jobCap: status.jobCap ?? 50,
      accountSlots: status.accountSlots ?? { used: 0, total: 23 },
      scheduleSlots: status.scheduleSlots ?? { used: 0, total: 46 },
    });

    setPayments(pay.payments ?? []);
    setRecentJobs(jobs.recentJobs ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function generateCodes() {
    setGenerating(true);
    const res = await fetch("/api/admin/codes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ count: codeCount, tier: codeTier }),
    });
    const data = await res.json();
    setGeneratedCodes(data.codes ?? []);
    setGenerating(false);
  }

  async function bulkAnnounce() {
    setAnnouncing(true);
    await fetch("/api/admin/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "announce", message: announceText }),
    });
    setAnnounceText("");
    setAnnouncing(false);
  }

  async function handlePayment(id: string, action: "confirm" | "reject") {
    setActing(id);
    await fetch(`/api/payments/${id}/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    setPayments((prev) => prev.filter((p) => p.id !== id));
    setActing(null);
  }

  if (!stats || !capacity) {
    return <div className="p-6 font-mono text-xs text-muted-foreground uppercase">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="font-mono text-lg font-bold uppercase tracking-wide">Admin Dashboard</h1>
        <div className="flex gap-2">
          <Link href="/admin/users" className="border-2 border-border px-3 py-1.5 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
            Users
          </Link>
          <Link href="/admin/payments" className="border-2 border-border px-3 py-1.5 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
            Payments
          </Link>
        </div>
      </div>

      {/* Revenue Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="MRR" value={`£${stats.mrr}`} />
        <StatCard label="Active Users" value={String(stats.activeUsers)} />
        <StatCard label="Total Jobs" value={String(stats.totalJobs)} />
        <StatCard label="Active Schedules" value={String(stats.activeSchedules)} />
      </div>

      {/* Capacity + Tier Breakdown */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-4">Platform Capacity</div>
          <CapacityBar label="Daily Jobs" used={capacity.jobsToday} max={capacity.jobCap} />
          <CapacityBar label="Account Slots" used={capacity.accountSlots.used} max={capacity.accountSlots.total} />
          <CapacityBar label="Schedule Slots" used={capacity.scheduleSlots.used} max={capacity.scheduleSlots.total} />
          {(capacity.jobsToday >= capacity.jobCap * 0.8 || capacity.accountSlots.used >= capacity.accountSlots.total * 0.8 || capacity.scheduleSlots.used >= capacity.scheduleSlots.total * 0.8) && (
            <div className="mt-3 border-2 border-red-900 dark:border-red-500 p-2 font-mono text-[10px] text-red-900 dark:text-red-400 uppercase font-bold">
              Capacity running low — purchase more slots
            </div>
          )}
        </div>

        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-4">Tier Breakdown</div>
          <div className="space-y-2">
            {Object.entries(stats.tiers).map(([tier, count]) => (
              <div key={tier} className="flex justify-between font-mono text-xs">
                <span className="text-muted-foreground">{tier}</span>
                <span className="font-bold">{count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Pending Payments */}
      <div className="border-2 border-border p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground">Pending Payments</div>
          <Link href="/admin/payments" className="font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors uppercase">View All</Link>
        </div>
        {payments.length === 0 ? (
          <div className="font-mono text-xs text-muted-foreground">No pending payments</div>
        ) : (
          <div className="space-y-2">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-2 border-border p-3">
                <div>
                  <div className="font-mono text-xs font-bold">{p.user.name ?? p.user.email}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    Ref: {p.reference} · £{p.amount} · {p.tier}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handlePayment(p.id, "confirm")} disabled={acting === p.id}
                    className="border-2 border-green-900 dark:border-green-500 px-3 py-1 font-mono text-[10px] font-bold uppercase text-green-900 dark:text-green-400 hover:bg-green-900/10 disabled:opacity-50 transition-colors">
                    Confirm
                  </button>
                  <button onClick={() => handlePayment(p.id, "reject")} disabled={acting === p.id}
                    className="border-2 border-red-900 dark:border-red-500 px-3 py-1 font-mono text-[10px] font-bold uppercase text-red-900 dark:text-red-400 hover:bg-red-900/10 disabled:opacity-50 transition-colors">
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 sm:grid-cols-3">
        {/* Generate Codes */}
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-3">Generate Codes</div>
          <div className="flex gap-2 mb-2">
            <input type="number" min={1} max={50} value={codeCount} onChange={(e) => setCodeCount(Number(e.target.value))}
              className="w-16 border-2 border-border bg-background px-2 py-1 font-mono text-xs" />
            <select value={codeTier} onChange={(e) => setCodeTier(e.target.value)}
              className="flex-1 border-2 border-border bg-background px-2 py-1 font-mono text-xs font-bold uppercase">
              <option value="STARTER">Starter</option>
              <option value="PLUS">Plus</option>
              <option value="EXAM_PASS">Exam Pass</option>
            </select>
          </div>
          <button onClick={generateCodes} disabled={generating}
            className="w-full border-2 border-foreground bg-primary py-2 font-mono text-xs font-bold uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-colors">
            {generating ? "Generating..." : "Generate"}
          </button>
          {generatedCodes.length > 0 && (
            <div className="mt-2 max-h-24 overflow-y-auto">
              {generatedCodes.map((c, i) => (
                <div key={i} className="font-mono text-[10px] text-muted-foreground">{c}</div>
              ))}
            </div>
          )}
        </div>

        {/* Bulk Announce */}
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-3">Announce</div>
          <textarea value={announceText} onChange={(e) => setAnnounceText(e.target.value)} rows={3} placeholder="Message to all users..."
            className="mb-2 w-full border-2 border-border bg-background px-2 py-1 font-mono text-xs resize-none" />
          <button onClick={bulkAnnounce} disabled={announcing || !announceText.trim()}
            className="w-full border-2 border-foreground bg-primary py-2 font-mono text-xs font-bold uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-colors">
            {announcing ? "Sending..." : "Send to All"}
          </button>
        </div>

        {/* Impersonate */}
        <div className="border-2 border-border p-4">
          <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-3">Impersonate User</div>
          <input type="email" value={impersonateEmail} onChange={(e) => setImpersonateEmail(e.target.value)} placeholder="user@email.com"
            className="mb-2 w-full border-2 border-border bg-background px-2 py-1 font-mono text-xs" />
          <button onClick={() => { if (impersonateEmail) window.location.href = `/api/admin/impersonate?email=${encodeURIComponent(impersonateEmail)}`; }}
            disabled={!impersonateEmail.trim()}
            className="w-full border-2 border-foreground bg-primary py-2 font-mono text-xs font-bold uppercase text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-colors">
            Impersonate
          </button>
        </div>
      </div>

      {/* Recent Jobs */}
      <div className="border-2 border-border p-4">
        <div className="font-mono text-xs font-bold uppercase text-muted-foreground mb-4">Recent Jobs</div>
        {recentJobs.length === 0 ? (
          <div className="font-mono text-xs text-muted-foreground">No recent jobs</div>
        ) : (
          <div className="space-y-1">
            {recentJobs.map((job) => (
              <div key={job.id} className="flex items-center justify-between py-1 border-b border-border last:border-0">
                <div className="font-mono text-xs">
                  <span className="font-bold">{job.user.name || job.user.email}</span>
                  <span className="text-muted-foreground"> · {job.account.platform}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`border-2 px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    job.status === "COMPLETED" ? "border-green-900 dark:border-green-500 text-green-900 dark:text-green-400" :
                    job.status === "RUNNING" ? "border-blue-900 dark:border-blue-500 text-blue-900 dark:text-blue-400" :
                    job.status === "FAILED" ? "border-red-900 dark:border-red-500 text-red-900 dark:text-red-400" :
                    "border-border text-muted-foreground"
                  }`}>
                    {job.status}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {new Date(job.createdAt).toLocaleString("en-GB")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-2 border-border p-4">
      <div className="font-mono text-[10px] font-bold uppercase text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-2xl font-bold">{value}</div>
    </div>
  );
}

function CapacityBar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = Math.min((used / max) * 100, 100);
  const isHigh = pct >= 80;
  const isCritical = pct >= 95;

  return (
    <div className="mb-3">
      <div className="flex justify-between font-mono text-[10px] mb-1">
        <span className="text-muted-foreground uppercase">{label}</span>
        <span className={`font-bold ${isCritical ? "text-red-900 dark:text-red-400" : isHigh ? "text-amber-900 dark:text-amber-400" : ""}`}>
          {used}/{max}
        </span>
      </div>
      <div className="h-1.5 w-full bg-border">
        <div
          className={`h-full transition-all ${
            isCritical ? "bg-red-900 dark:bg-red-500" : isHigh ? "bg-amber-900 dark:bg-amber-500" : "bg-green-900 dark:bg-green-500"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
