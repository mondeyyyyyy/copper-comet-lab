"use client";

const DISCORD = process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "#";

const faqs = [
  { q: "how do i add a platform?", a: "go to accounts, hit add account, pick the platform and sign in. we handle the rest." },
  { q: "how long does automation take?", a: "depends on the platform and how much work there is. most jobs finish in under 10 minutes." },
  { q: "can my school see this?", a: "no. we run everything through proxies and the work looks like it was done by you at home." },
  { q: "what happens when my trial ends?", a: "you get locked out until you pay. no exceptions, no extensions." },
  { q: "can i get a refund?", a: "no. read the terms before you pay." },
  { q: "how do i cancel?", a: "just dont pay for next month. theres no recurring billing to cancel." },
  { q: "the bot isnt responding", a: "check #status in the discord. if everythings green, open a ticket." },
  { q: "my homework came back wrong", a: "open a ticket with the job ID. well look into it and rerun if needed." },
];

export default function HelpPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="mb-1 font-mono text-2xl font-bold uppercase tracking-tight">help</h1>
      <p className="mb-8 font-mono text-sm text-muted-foreground">
        if its not here ask rio in the{" "}
        <a href={DISCORD} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">discord</a>
      </p>

      <div className="space-y-4">
        {faqs.map((faq, i) => (
          <div key={i} className="border-2 border-border p-4">
            <p className="mb-1 font-mono text-sm font-bold">{faq.q}</p>
            <p className="font-mono text-sm text-muted-foreground">{faq.a}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 border-2 border-foreground p-6">
        <p className="mb-2 font-mono text-sm font-bold uppercase">need more help?</p>
        <p className="mb-4 font-mono text-sm text-muted-foreground">
          open a ticket in the discord or dm rio directly. he usually replies pretty quick.
        </p>
        <a
          href={DISCORD}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block border-2 border-foreground px-5 py-2.5 font-mono text-xs font-bold uppercase hover:bg-foreground hover:text-background transition-colors"
        >
          join discord
        </a>
      </div>
    </div>
  );
}
