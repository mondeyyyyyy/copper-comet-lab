"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";

const TIERS = {
  STARTER: { label: "Starter", price: 5, period: "/month" },
  PLUS: { label: "Plus", price: 10, period: "/month" },
  EXAM_PASS: { label: "Exam Pass", price: 15, period: "one-off" },
} as const;

type TierKey = keyof typeof TIERS;

export default function PaymentVerifyPage() {
  const { data: session } = useSession();
  const [selectedTier, setSelectedTier] = useState<TierKey>("STARTER");
  const [submitted, setSubmitted] = useState(false);
  const [reference, setReference] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "confirmed">("idle");
  const [copied, setCopied] = useState<"ref" | "sort" | "acc" | null>(null);

  const tier = TIERS[selectedTier];
  const username = session?.user?.name ?? session?.user?.email?.split("@")[0] ?? "user";
  const ref = reference || `CTRL-${username.toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  function copyText(text: string, field: "ref" | "sort" | "acc") {
    navigator.clipboard.writeText(text);
    setCopied(field);
    setTimeout(() => setCopied(null), 1500);
  }

  async function submitPayment() {
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: selectedTier, reference: ref }),
    });
    if (res.ok) {
      const data = await res.json();
      setReference(data.reference ?? ref);
      setSubmitted(true);
      setStatus("pending");
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 p-6">
      <h1 className="font-mono text-lg font-bold uppercase tracking-wide">Payment</h1>
      <p className="font-mono text-xs text-muted-foreground">pick a tier, send a bank transfer, done.</p>

      {/* Tier selection */}
      <div className="space-y-2">
        <div className="font-mono text-xs font-bold uppercase text-muted-foreground">pick one</div>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(TIERS) as TierKey[]).map((key) => {
            const t = TIERS[key];
            return (
              <button
                key={key}
                onClick={() => !submitted && setSelectedTier(key)}
                className={`border-2 p-3 text-left font-mono text-xs transition-colors ${
                  selectedTier === key
                    ? "border-foreground bg-foreground/5 font-bold"
                    : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
                } ${submitted ? "pointer-events-none" : ""}`}
              >
                <div className="font-bold uppercase">{t.label}</div>
                <div className="mt-1 text-muted-foreground">
                  £{t.price} {t.period}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Amount */}
      <div className="border-2 border-foreground p-4">
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-xs font-bold uppercase">total</span>
          <span className="font-mono text-2xl font-bold">£{tier.price}</span>
        </div>
        <div className="mt-1 font-mono text-[10px] text-muted-foreground uppercase">{tier.label} — {tier.period}</div>
      </div>

      {/* Bank details */}
      <div className="border-2 border-border p-4 space-y-3">
        <div className="font-mono text-xs font-bold uppercase">send it here</div>
        <div className="space-y-2 font-mono text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">sort code</span>
            <button onClick={() => copyText("404700", "sort")} className="font-bold hover:underline">
              40-47-XX {copied === "sort" ? "✓" : ""}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">account no.</span>
            <button onClick={() => copyText("1234XXXX", "acc")} className="font-bold hover:underline">
              1234XXXX {copied === "acc" ? "✓" : ""}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">reference</span>
            <button onClick={() => copyText(ref, "ref")} className="font-bold break-all text-right hover:underline">
              {ref} {copied === "ref" ? "✓" : ""}
            </button>
          </div>
        </div>
        <div className="border-t-2 border-border pt-3 font-mono text-[10px] text-muted-foreground">
          tap any value to copy it. use the exact reference or we cant match your payment.
        </div>
      </div>

      {/* How it works */}
      <div className="border-2 border-border p-4 space-y-2">
        <div className="font-mono text-xs font-bold uppercase">how it works</div>
        <ol className="list-decimal list-inside space-y-1 font-mono text-[11px] text-muted-foreground">
          <li>open your banking app</li>
          <li>send £{tier.price} to the details above</li>
          <li>use the exact reference</li>
          <li>tap the button below</li>
          <li>we confirm it within 24hrs and you get a dm</li>
        </ol>
      </div>

      {/* Status */}
      {status !== "idle" && (
        <div className={`border-2 p-4 ${status === "confirmed" ? "border-green-800" : "border-yellow-800"}`}>
          <div className="flex items-center gap-3">
            {status === "confirmed" ? (
              <svg width="16" height="16" viewBox="0 0 16 16" className="text-green-800 dark:text-green-500 flex-shrink-0">
                <path d="M3 8l3 3 7-7" stroke="currentColor" strokeWidth="2" fill="none" />
              </svg>
            ) : (
              <div className="h-2 w-2 bg-yellow-800 dark:bg-yellow-500 flex-shrink-0" />
            )}
            <div>
              <div className={`font-mono text-xs font-bold uppercase ${status === "confirmed" ? "text-green-800 dark:text-green-500" : "text-yellow-800 dark:text-yellow-500"}`}>
                {status === "confirmed" ? "youre in" : "waiting on confirmation"}
              </div>
              {status === "pending" && (
                <div className="font-mono text-[10px] text-muted-foreground mt-1">
                  payments are checked manually. give it up to 24 hours.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Submit */}
      {!submitted ? (
        <button
          onClick={submitPayment}
          className="w-full border-2 border-foreground bg-foreground py-3 font-mono text-xs font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground"
        >
          ive sent it
        </button>
      ) : (
        <div className="text-center font-mono text-xs text-muted-foreground">
          your {tier.label} tier gets turned on once we see it. check back or wait for a discord dm.
        </div>
      )}

      {/* Note */}
      <div className="font-mono text-[10px] text-muted-foreground leading-relaxed">
        if your payment doesnt get matched after 24 hours open a ticket in the discord and well sort it out.
      </div>
    </div>
  );
}
