"use client";

import { useEffect, useState, useCallback } from "react";

interface User {
  id: string;
  name: string | null;
  email: string;
  tier: string;
  createdAt: string;
  lastActiveAt: string | null;
  jobsCompleted: number;
  active: boolean;
}

const TIER_STYLE: Record<string, string> = {
  STARTER: "border-foreground text-foreground",
  PLUS: "border-blue-900 dark:border-blue-400 text-blue-900 dark:text-blue-400",
  EXAM_PASS: "border-purple-900 dark:border-purple-400 text-purple-900 dark:text-purple-400",
  TRIAL: "border-amber-900 dark:border-amber-400 text-amber-900 dark:text-amber-400",
  EXPIRED: "border-border text-muted-foreground",
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (tierFilter !== "ALL") params.set("tier", tierFilter);
    const res = await fetch(`/api/admin/analytics?users=true&${params}`);
    const data = await res.json();
    setUsers(data.users ?? []);
    setLoading(false);
  }, [search, tierFilter]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  async function toggleActive(userId: string, currentlyActive: boolean) {
    setActing(userId);
    await fetch("/api/admin/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: currentlyActive ? "deactivate" : "activate",
        userIds: [userId],
      }),
    });
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, active: !currentlyActive } : u))
    );
    setActing(null);
  }

  function impersonate(email: string) {
    window.location.href = `/api/admin/impersonate?email=${encodeURIComponent(email)}`;
  }

  return (
    <div className="space-y-6">
      <h1 className="font-mono text-lg font-bold uppercase tracking-wide">User Management</h1>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] border-2 border-border bg-background px-3 py-2 font-mono text-xs focus:outline-none focus:border-foreground"
        />
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          className="border-2 border-border bg-background px-3 py-2 font-mono text-xs font-bold uppercase"
        >
          <option value="ALL">All Tiers</option>
          <option value="TRIAL">Trial</option>
          <option value="STARTER">Starter</option>
          <option value="PLUS">Plus</option>
          <option value="EXAM_PASS">Exam Pass</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      {/* Stats bar */}
      <div className="flex gap-4 font-mono text-[10px] text-muted-foreground uppercase">
        <span>{users.length} users</span>
        <span>{users.filter((u) => u.tier === "PLUS").length} plus</span>
        <span>{users.filter((u) => u.tier === "STARTER").length} starter</span>
        <span>{users.filter((u) => u.tier === "TRIAL").length} trial</span>
      </div>

      {/* User Table */}
      {loading ? (
        <div className="border-2 border-border p-6 text-center font-mono text-xs text-muted-foreground uppercase">Loading...</div>
      ) : users.length === 0 ? (
        <div className="border-2 border-border p-6 text-center font-mono text-xs text-muted-foreground uppercase">No users found</div>
      ) : (
        <div className="border-2 border-border">
          {/* Header */}
          <div className="grid grid-cols-[1fr_80px_80px_100px_100px_120px] gap-2 border-b-2 border-border p-3 font-mono text-[10px] font-bold uppercase text-muted-foreground">
            <span>User</span>
            <span>Tier</span>
            <span>Jobs</span>
            <span>Signed Up</span>
            <span>Last Active</span>
            <span>Actions</span>
          </div>

          {/* Rows */}
          {users.map((user) => (
            <div
              key={user.id}
              className="grid grid-cols-[1fr_80px_80px_100px_100px_120px] gap-2 border-b border-border p-3 items-center last:border-0"
            >
              <div>
                <div className="font-mono text-xs font-bold">{user.name ?? "—"}</div>
                <div className="font-mono text-[10px] text-muted-foreground">{user.email}</div>
              </div>
              <span className={`inline-block border-2 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-center ${TIER_STYLE[user.tier] ?? "border-border text-muted-foreground"}`}>
                {user.tier}
              </span>
              <span className="font-mono text-xs">{user.jobsCompleted}</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {new Date(user.createdAt).toLocaleDateString("en-GB")}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {user.lastActiveAt ? new Date(user.lastActiveAt).toLocaleDateString("en-GB") : "—"}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => impersonate(user.email)}
                  className="border-2 border-border px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors"
                >
                  View
                </button>
                <button
                  onClick={() => toggleActive(user.id, user.active)}
                  disabled={acting === user.id}
                  className={`border-2 px-2 py-0.5 font-mono text-[10px] font-bold uppercase transition-colors disabled:opacity-50 ${
                    user.active
                      ? "border-red-900 dark:border-red-500 text-red-900 dark:text-red-400 hover:bg-red-900/10"
                      : "border-green-900 dark:border-green-500 text-green-900 dark:text-green-400 hover:bg-green-900/10"
                  }`}
                >
                  {user.active ? "Deact" : "Activ"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
