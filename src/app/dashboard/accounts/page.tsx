"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { PLATFORMS } from "@/lib/platforms";

interface Account {
  id: string;
  platform: string;
  nickname: string | null;
  username: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [platform, setPlatform] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    fetchAccounts();
  }, []);

  async function fetchAccounts() {
    const res = await fetch("/api/accounts");
    if (res.ok) {
      setAccounts(await res.json());
    }
    setLoading(false);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAdding(true);

    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform, username, password, nickname: nickname || undefined }),
    });

    setAdding(false);

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Failed to add account");
      return;
    }

    setShowAdd(false);
    setPlatform("");
    setUsername("");
    setPassword("");
    setNickname("");
    fetchAccounts();
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this account? This cannot be undone.")) return;

    await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    fetchAccounts();
  }

  const connectedPlatforms = new Set(accounts.map((a) => a.platform));
  const availablePlatforms = PLATFORMS.filter(
    (p) => !connectedPlatforms.has(p.key)
  );

  if (loading) {
    return <div className="text-sm text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">🔗 Accounts</h1>
          <p className="text-sm text-muted-foreground">
            Connect your school platform accounts
          </p>
        </div>
        {availablePlatforms.length > 0 && (
          <Button onClick={() => setShowAdd(!showAdd)}>
            {showAdd ? "Cancel" : "Add account"}
          </Button>
        )}
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-border bg-card p-6 space-y-4"
        >
          {error && (
            <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-sm font-medium">Platform</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              required
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">Select platform...</option>
              {availablePlatforms.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.emoji} {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Username / Email</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder="Your login"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder="Your password"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Nickname (optional)</label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="A name to remember this by"
            />
          </div>

          <Button type="submit" disabled={adding}>
            {adding ? "Adding..." : "Add account"}
          </Button>
        </form>
      )}

      {accounts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-12 text-center">
          <p className="text-muted-foreground">No accounts connected yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add your first school platform account to get started
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {accounts.map((account) => {
            const platformInfo = PLATFORMS.find(
              (p) => p.key === account.platform
            );
            return (
              <div
                key={account.id}
                className="flex items-center justify-between rounded-lg border border-border bg-card p-4"
              >
                <div>
                  <p className="font-medium">
                    {platformInfo?.emoji ?? "📦"} {platformInfo?.label ?? account.platform}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {account.nickname || account.username}
                  </p>
                  {account.lastUsedAt && (
                    <p className="text-xs text-muted-foreground">
                      Last used:{" "}
                      {new Date(account.lastUsedAt).toLocaleDateString("en-GB")}
                    </p>
                  )}
                </div>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDelete(account.id)}
                >
                  Remove
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
