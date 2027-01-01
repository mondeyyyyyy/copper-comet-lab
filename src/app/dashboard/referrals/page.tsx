"use client";

import { useEffect, useState } from "react";

interface ReferralData {
  code: string;
  totalReferred: number;
  activeReferred: number;
  totalEarned: number;
  maxDiscount: number;
  referrals: { name: string; active: boolean; joinedAt: string }[];
}

export default function ReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/user/referrals").then((r) => r.json()).then(setData);
  }, []);

  const copy = () => {
    if (!data) return;
    navigator.clipboard.writeText(data.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!data) return <div className="flex gap-1.5 py-12"><div className="h-2 w-8 animate-pulse bg-foreground" /><div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "150ms" }} /><div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "300ms" }} /></div>;

  return (
    <div className="max-w-2xl">
      <h1 className="mb-1 font-mono text-2xl font-bold uppercase tracking-tight">referrals</h1>
      <p className="mb-8 font-mono text-sm text-muted-foreground">
        get people to sign up with your code. you get 2 quid off, they get a quid off. max 5 off per month.
      </p>

      <div className="mb-8 border-2 border-foreground p-6">
        <p className="mb-2 font-mono text-xs uppercase text-muted-foreground">your code</p>
        <div className="flex items-center gap-3">
          <span className="font-mono text-2xl font-bold tracking-widest">{data.code}</span>
          <button onClick={copy} className="border-2 border-border px-3 py-1 font-mono text-xs uppercase hover:border-foreground transition-colors">
            {copied ? "copied" : "copy"}
          </button>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-3 gap-4">
        <div className="border-2 border-border p-4">
          <p className="font-mono text-xs uppercase text-muted-foreground">referred</p>
          <p className="mt-1 font-mono text-2xl font-bold">{data.totalReferred}</p>
        </div>
        <div className="border-2 border-border p-4">
          <p className="font-mono text-xs uppercase text-muted-foreground">active</p>
          <p className="mt-1 font-mono text-2xl font-bold">{data.activeReferred}</p>
        </div>
        <div className="border-2 border-border p-4">
          <p className="font-mono text-xs uppercase text-muted-foreground">earned</p>
          <p className="mt-1 font-mono text-2xl font-bold">{data.totalEarned > 0 ? `£${data.totalEarned}` : "-"}</p>
        </div>
      </div>

      {data.referrals.length > 0 && (
        <div>
          <p className="mb-3 font-mono text-xs font-bold uppercase">people youve referred</p>
          <div className="space-y-2">
            {data.referrals.map((r, i) => (
              <div key={i} className="flex items-center justify-between border-2 border-border p-3">
                <div className="flex items-center gap-2">
                  <div className={`h-2 w-2 ${r.active ? "bg-green-800 dark:bg-green-500" : "bg-muted-foreground"}`} />
                  <span className="font-mono text-sm">{r.name}</span>
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  {new Date(r.joinedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
