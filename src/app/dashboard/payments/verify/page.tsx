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

  const tier = TIERS[selectedTier];
  const username = session?.user?.name ?? session?.user?.email?.split("@")[0] ?? "user";
  const ref = reference || `CTRL-${username.toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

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
      <p className="font-mono text-xs text-muted-foreground">Pick a tier and pay by bank transfer or Revolut.</p>

      {/* Tier selection */}
      <div className="space-y-2">
        <div className="font-mono text-xs font-bold uppercase text-muted-foreground">Select Tier</div>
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
          <span className="font-mono text-xs font-bold uppercase">Total</span>
          <span className="font-mono text-2xl font-bold">£{tier.price}</span>
        </div>
        <div className="mt-1 font-mono text-[10px] text-muted-foreground uppercase">{tier.label} — {tier.period}</div>
      </div>

      {/* Bank details */}
      <div className="border-2 border-border p-4 space-y-3">
        <div className="font-mono text-xs font-bold uppercase">Bank Transfer</div>
        <div className="grid grid-cols-2 gap-y-2 font-mono text-xs">
          <span className="text-muted-foreground">Sort Code</span>
          <span className="font-bold">40-47-XX</span>
          <span className="text-muted-foreground">Account No.</span>
          <span className="font-bold">1234XXXX</span>
          <span className="text-muted-foreground">Reference</span>
          <span className="font-bold break-all">{ref}</span>
        </div>
        <div className="border-t-2 border-border pt-3 font-mono text-[10px] text-muted-foreground">
          Use the exact reference above or your payment won&apos;t be matched.
        </div>
      </div>

      {/* QR code placeholder */}
      <div className="flex justify-center">
        <svg width="120" height="120" viewBox="0 0 120 120" className="border-2 border-border">
          <rect width="120" height="120" className="fill-background" />
          <rect x="10" y="10" width="100" height="100" className="fill-foreground/10" />
          <rect x="20" y="20" width="30" height="30" className="fill-foreground" />
          <rect x="70" y="20" width="30" height="30" className="fill-foreground" />
          <rect x="20" y="70" width="30" height="30" className="fill-foreground" />
          <rect x="70" y="70" width="20" height="20" className="fill-foreground" />
          <rect x="45" y="45" width="30" height="30" className="fill-foreground" />
          <text x="60" y="115" textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: "7px", fontFamily: "monospace" }}>
            SCAN TO PAY
          </text>
        </svg>
      </div>

      {/* Revolut alternative */}
      <div className="border-2 border-border p-4 text-center">
        <div className="font-mono text-xs text-muted-foreground mb-2">Or pay instantly:</div>
        <a
          href="https://revolut.me/contrail"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block border-2 border-foreground bg-foreground px-6 py-2 font-mono text-xs font-bold uppercase text-background transition-colors hover:bg-background hover:text-foreground"
        >
          Pay via Revolut
        </a>
        <div className="mt-2 font-mono text-[10px] text-muted-foreground">
          Any UK bank card or debit card. Apple Pay supported.
        </div>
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
                {status === "confirmed" ? "Payment Confirmed" : "Awaiting Confirmation"}
              </div>
              {status === "pending" && (
                <div className="font-mono text-[10px] text-muted-foreground mt-1">
                  Payments are confirmed manually. Allow up to 24 hours.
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
          I&apos;ve Sent the Payment
        </button>
      ) : (
        <div className="text-center font-mono text-xs text-muted-foreground">
          We&apos;ll activate your {tier.label} tier once confirmed. Check back or wait for a Discord DM.
        </div>
      )}

      {/* Note */}
      <div className="font-mono text-[10px] text-muted-foreground leading-relaxed">
        Payments are confirmed manually. Allow up to 24 hours. If your payment isn&apos;t matched after 24 hours, open a ticket in the Discord.
      </div>
    </div>
  );
}
