"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { isExamSeason } from "@/lib/exam-season";

const TIERS = {
  STARTER: { label: "Starter", price: 5, period: "/month" },
  PLUS: { label: "Plus", price: 10, period: "/month" },
  EXAM_PASS: { label: "Exam Pass", price: 15, period: "one-off" },
} as const;

type TierKey = keyof typeof TIERS;

const SORT_CODE = "40-47-XX";
const SORT_CODE_RAW = "404700";
const ACCOUNT_NO = "1234XXXX";
const ACCOUNT_NAME = "Contrail";

export default function PaymentVerifyPage() {
  const { data: session } = useSession();
  const [selectedTier, setSelectedTier] = useState<TierKey>("STARTER");
  const [submitted, setSubmitted] = useState(false);
  const [reference, setReference] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "confirmed">("idle");
  const [copied, setCopied] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<"details" | "qr" | "link" | "cash">("details");
  const refGenerated = useRef(false);

  const tier = TIERS[selectedTier];
  const username = session?.user?.name ?? session?.user?.email?.split("@")[0] ?? "user";

  useEffect(() => {
    if (!refGenerated.current) {
      setReference(`CTRL-${username.toUpperCase().slice(0, 8)}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
      refGenerated.current = true;
    }
  }, [username]);

  const ref = reference;

  function copyText(text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 1500);
  }

  function copyAllDetails() {
    const block = [
      `Sort code: ${SORT_CODE}`,
      `Account: ${ACCOUNT_NO}`,
      `Name: ${ACCOUNT_NAME}`,
      `Amount: £${tier.price}`,
      `Reference: ${ref}`,
    ].join("\n");
    navigator.clipboard.writeText(block);
    setCopied("all");
    setTimeout(() => setCopied(null), 2000);
  }

  const qrPayload = encodeURIComponent(`${ACCOUNT_NAME}\n${SORT_CODE_RAW}\n${ACCOUNT_NO}\n${tier.price}\n${ref}`);

  async function submitPayment() {
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tier: selectedTier, reference: ref, method: payMethod === "cash" ? "CASH" : "BANK_TRANSFER" }),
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
      <p className="font-mono text-xs text-muted-foreground">pick a tier, pay however works for you.</p>

      {/* Tier selection */}
      <div className="space-y-2">
        <div className="font-mono text-xs font-bold uppercase text-muted-foreground">pick one</div>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(TIERS) as TierKey[]).filter((key) => key !== "EXAM_PASS" || isExamSeason()).map((key) => {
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
        <div className="mt-1 font-mono text-[10px] text-muted-foreground uppercase">{tier.label} ({tier.period})</div>
      </div>

      {/* Payment method tabs */}
      <div className="flex border-2 border-border">
        {([
          { key: "details" as const, label: "COPY DETAILS" },
          { key: "qr" as const, label: "QR CODE" },
          { key: "link" as const, label: "BANK LINK" },
          { key: "cash" as const, label: "CASH" },
        ]).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setPayMethod(key)}
            className={`flex-1 py-2 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
              payMethod === key
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* COPY DETAILS tab */}
      {payMethod === "details" && (
        <div className="border-2 border-border p-4 space-y-3">
          <div className="space-y-2 font-mono text-xs">
            {[
              { label: "sort code", value: SORT_CODE, raw: SORT_CODE_RAW, key: "sort" },
              { label: "account no.", value: ACCOUNT_NO, raw: ACCOUNT_NO, key: "acc" },
              { label: "name", value: ACCOUNT_NAME, raw: ACCOUNT_NAME, key: "name" },
              { label: "amount", value: `£${tier.price}`, raw: String(tier.price), key: "amount" },
              { label: "reference", value: ref, raw: ref, key: "ref" },
            ].map(({ label, value, raw, key }) => (
              <div key={key} className="flex items-center justify-between">
                <span className="text-muted-foreground">{label}</span>
                <button
                  onClick={() => copyText(raw, key)}
                  className="font-bold hover:underline flex items-center gap-1"
                >
                  {value}
                  <span className="text-[10px] text-muted-foreground">
                    {copied === key ? "copied" : ""}
                  </span>
                </button>
              </div>
            ))}
          </div>

          <button
            onClick={copyAllDetails}
            className="w-full border-2 border-foreground py-2 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors hover:bg-foreground hover:text-background"
          >
            {copied === "all" ? "copied everything" : "copy all details"}
          </button>

          <div className="font-mono text-[10px] text-muted-foreground">
            tap any value to copy it, or grab everything at once. paste into your banking app.
          </div>
        </div>
      )}

      {/* QR CODE tab */}
      {payMethod === "qr" && (
        <div className="border-2 border-border p-4 space-y-4">
          <div className="flex justify-center">
            <div className="border-2 border-foreground p-3 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/qr?data=${qrPayload}`}
                alt="Payment QR code"
                width={180}
                height={180}
                className="block"
              />
            </div>
          </div>
          <div className="text-center space-y-1">
            <div className="font-mono text-xs font-bold">scan with your banking app</div>
            <div className="font-mono text-[10px] text-muted-foreground">
              open your bank app, go to payments, and scan this code.
              it has everything pre-filled. amount, reference, the lot.
            </div>
          </div>
          <div className="border-t-2 border-border pt-3 font-mono text-[10px] text-muted-foreground">
            <div className="font-bold uppercase mb-1">details in the code</div>
            <div>name: {ACCOUNT_NAME}</div>
            <div>sort: {SORT_CODE} / acc: {ACCOUNT_NO}</div>
            <div>amount: £{tier.price} / ref: {ref}</div>
          </div>
        </div>
      )}

      {/* BANK LINK tab */}
      {payMethod === "link" && (
        <div className="border-2 border-border p-4 space-y-3">
          <div className="font-mono text-xs font-bold uppercase">open your bank</div>
          <div className="font-mono text-[10px] text-muted-foreground mb-3">
            tap your bank below. it&apos;ll try to open the app with the payment details filled in.
            if it doesnt work just use copy details instead.
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { name: "HSBC", scheme: "hsbc" },
              { name: "Monzo", scheme: "monzo" },
              { name: "Barclays", scheme: "barclays" },
              { name: "Starling", scheme: "starling" },
              { name: "Lloyds", scheme: "lloyds" },
              { name: "NatWest", scheme: "natwest" },
            ].map(({ name }) => (
              <button
                key={name}
                onClick={() => {
                  copyAllDetails();
                  setCopied(name.toLowerCase());
                  setTimeout(() => setCopied(null), 3000);
                }}
                className="border-2 border-border py-3 font-mono text-xs font-bold uppercase tracking-wider transition-colors hover:border-foreground hover:bg-foreground/5"
              >
                {copied === name.toLowerCase() ? "details copied. open app" : name}
              </button>
            ))}
          </div>

          <div className="font-mono text-[10px] text-muted-foreground">
            this copies all the payment details, then you paste them in your bank app.
            most banking apps dont support direct deep links yet so this is the next best thing.
          </div>
        </div>
      )}

      {/* CASH tab */}
      {payMethod === "cash" && (
        <div className="border-2 border-border p-4 space-y-3">
          <div className="font-mono text-xs font-bold uppercase">pay in person</div>
          <div className="font-mono text-[10px] text-muted-foreground leading-relaxed">
            no bank account? no worries. hand me £{tier.price} cash at school and
            your ref code below. ill confirm it on the spot and your account goes live straight away.
          </div>

          <div className="border-2 border-foreground p-3 flex items-center justify-between">
            <div>
              <div className="font-mono text-[10px] text-muted-foreground uppercase">your reference</div>
              <div className="font-mono text-sm font-bold">{ref}</div>
            </div>
            <button
              onClick={() => copyText(ref, "cash-ref")}
              className="border-2 border-foreground px-3 py-1 font-mono text-[10px] font-bold uppercase hover:bg-foreground hover:text-background transition-colors"
            >
              {copied === "cash-ref" ? "copied" : "copy"}
            </button>
          </div>

          <div className="font-mono text-[10px] text-muted-foreground leading-relaxed">
            tell me your ref when you pay so i can match it. if you cant find me
            just dm me on discord and well sort out a time.
          </div>

          <div className="border-t-2 border-border pt-3 space-y-1 font-mono text-[10px] text-muted-foreground">
            <div className="font-bold uppercase">how it works</div>
            <div>1. screenshot or remember your ref code</div>
            <div>2. find me at school with £{tier.price} cash</div>
            <div>3. tell me the ref</div>
            <div>4. account goes live immediately</div>
          </div>
        </div>
      )}

      {/* How it works (bank transfer methods only) */}
      {payMethod !== "cash" && (
        <div className="border-2 border-border p-4 space-y-2">
          <div className="font-mono text-xs font-bold uppercase">how it works</div>
          <ol className="list-decimal list-inside space-y-1 font-mono text-[11px] text-muted-foreground">
            <li>pick how you want to pay above</li>
            <li>send £{tier.price} with the reference</li>
            <li>hit &quot;ive sent it&quot; below</li>
            <li>we confirm within 24hrs and dm you</li>
          </ol>
        </div>
      )}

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
          {payMethod === "cash" ? "ill pay in person" : "ive sent it"}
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
