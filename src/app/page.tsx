import Link from "next/link";
import { DeltaMark } from "@/components/logo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#060610] text-white antialiased selection:bg-indigo-500/30">
      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b border-white/[0.03] bg-[#060610]/70 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3.5">
          <Link href="/" className="flex items-center gap-2">
            <DeltaMark size={20} />
            <span className="text-[15px] font-semibold tracking-tight">
              Contrail
            </span>
          </Link>
          <div className="flex items-center gap-5">
            <Link
              href="/login"
              className="text-[13px] text-zinc-500 transition hover:text-zinc-300"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="rounded-full bg-white/[0.08] px-4 py-1.5 text-[13px] font-medium text-zinc-300 ring-1 ring-white/[0.06] transition hover:bg-white/[0.12] hover:text-white"
            >
              Request access
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero with contrail visual */}
      <section className="relative overflow-hidden px-5 pb-32 pt-24 sm:pt-32">
        {/* Sky gradient — dark navy fading to near-black */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(30,40,80,0.5),transparent)]" />

        {/* Contrail streaks — diagonal vapor trails */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -right-20 top-16 h-[1px] w-[600px] rotate-[18deg] bg-gradient-to-r from-transparent via-white/[0.06] to-transparent" />
          <div className="absolute -right-10 top-24 h-[1px] w-[500px] rotate-[18deg] bg-gradient-to-r from-transparent via-indigo-400/[0.08] to-transparent" />
          <div className="absolute right-10 top-32 h-[1px] w-[400px] rotate-[18deg] bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
          {/* Faint glow at the leading edge */}
          <div className="absolute -right-32 top-12 h-3 w-3 rounded-full bg-indigo-400/20 blur-sm" />
        </div>

        <div className="relative mx-auto max-w-2xl">
          <p className="mb-6 text-[11px] font-medium uppercase tracking-[0.3em] text-indigo-400/50">
            Invite only &middot; Altitude access
          </p>
          <h1 className="text-[2.75rem] font-bold leading-[1.08] tracking-tight sm:text-[3.75rem]">
            Leave a trail,
            <br />
            <span className="bg-gradient-to-r from-indigo-300 to-indigo-500 bg-clip-text text-transparent">
              not a trace.
            </span>
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-zinc-500">
            Homework automation that moves fast and stays invisible.
            17 platforms. Google Classroom. Photo solver. Done before
            you wake up.
          </p>
          <div className="mt-9 flex items-center gap-5">
            <Link
              href="/register"
              className="group relative overflow-hidden rounded-full bg-indigo-500 px-6 py-2.5 text-[13px] font-semibold text-white transition hover:bg-indigo-400"
            >
              <span className="relative z-10">Start 7-day trial</span>
              {/* Tiny trail on button hover */}
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            </Link>
            <Link
              href="#how"
              className="text-[13px] text-zinc-600 transition hover:text-zinc-400"
            >
              How it works &darr;
            </Link>
          </div>
        </div>
      </section>

      {/* Altitude bar — stats with flight theme */}
      <section className="border-y border-white/[0.03] bg-[#080814]">
        <div className="mx-auto grid max-w-4xl grid-cols-2 gap-6 px-5 py-10 sm:grid-cols-4">
          <AltStat value="17" label="Platforms" />
          <AltStat value="99.2%" label="Accuracy" />
          <AltStat value="<2m" label="Avg. time" />
          <AltStat value="0" label="Traces left" />
        </div>
      </section>

      {/* Engines */}
      <section className="px-5 py-24">
        <div className="mx-auto max-w-5xl">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.25em] text-indigo-400/40">
            Systems
          </p>
          <h2 className="mb-4 text-xl font-semibold tracking-tight">
            Four engines at altitude.
          </h2>
          <p className="mb-14 max-w-sm text-[13px] leading-relaxed text-zinc-600">
            Each handles a different flight path. They share telemetry
            so nothing gets missed.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <EngineCard
              code="ENG-01"
              name="Platform Engine"
              desc="Sparx, Bedrock, MathsWatch, Tassomai, Dr Frost and 12 more. Smart timing, accuracy ranges, anti-detection."
              stat="17 platforms"
            />
            <EngineCard
              code="ENG-02"
              name="Classroom Agent"
              desc="Scans Google Classroom. Learns your writing style from past work. Drafts that pass humanisation. Review or auto-submit."
              stat="Style-matched"
            />
            <EngineCard
              code="ENG-03"
              name="Photo Solver"
              desc="Snap any question. Full working and answer in seconds. Maths, science, english — anything."
              stat="Instant solve"
            />
            <EngineCard
              code="ENG-04"
              name="Past Paper Vault"
              desc="GCSE and A-level papers. Every board. AI-solved with marking schemes. Topic search and exam predictions."
              stat="AQA · Edexcel · OCR · WJEC"
            />
          </div>
        </div>
      </section>

      {/* How it works — flight plan */}
      <section
        id="how"
        className="border-t border-white/[0.03] bg-[#080814] px-5 py-24"
      >
        <div className="mx-auto max-w-3xl">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.25em] text-indigo-400/40">
            Flight plan
          </p>
          <h2 className="mb-14 text-xl font-semibold tracking-tight">
            Three steps to cruising altitude.
          </h2>

          <div className="relative">
            {/* Vertical trail line */}
            <div className="absolute left-[13px] top-2 h-[calc(100%-16px)] w-[1px] bg-gradient-to-b from-indigo-500/20 via-indigo-500/10 to-transparent" />

            <ol className="space-y-12">
              <FlightStep
                n="01"
                title="Connect your platforms"
                desc="Add school logins through the dashboard or Discord. AES-256 encrypted — nobody can read them. Not even us."
              />
              <FlightStep
                n="02"
                title="Set your flight path"
                desc="Accuracy range, timing, weekly schedule. Per-platform or one config for everything. Toggle Classroom automation on or off."
              />
              <FlightStep
                n="03"
                title="Autopilot"
                desc="Contrail runs overnight on schedule. Check the dashboard if you're curious. Get notified when tasks land."
              />
            </ol>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-white/[0.03] px-5 py-24">
        <div className="mx-auto max-w-4xl">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.25em] text-indigo-400/40">
            Clearance levels
          </p>
          <h2 className="mb-3 text-xl font-semibold tracking-tight">
            Pick your altitude.
          </h2>
          <p className="mb-12 text-[13px] text-zinc-600">
            7-day trial included. Bank transfer — no card needed.
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <TierCard
              name="Starter"
              callsign="STR"
              price="£5"
              period="/mo"
              items={[
                "Classroom agent",
                "AI Solver — 10/day",
                "Full past paper vault",
                "Marking schemes",
                "Exam predictor",
              ]}
            />
            <TierCard
              name="Plus"
              callsign="PLS"
              price="£10"
              period="/mo"
              accent
              items={[
                "Everything in Starter",
                "Platform automation — 3/day",
                "Unlimited solver",
                "Weekly scheduling",
                "Rush mode",
                "Revision tools",
                "Custom themes",
                "Priority queue",
              ]}
            />
            <TierCard
              name="Exam Pass"
              callsign="EXM"
              price="£15"
              period="one-off"
              items={[
                "Everything in Plus",
                "2 months access",
                "April – June window",
                "Exam season coverage",
              ]}
            />
          </div>

          <p className="mt-5 text-center text-[11px] text-zinc-700">
            One-off jobs available at £1 each, any tier.
          </p>
        </div>
      </section>

      {/* Quote */}
      <section className="border-t border-white/[0.03] bg-[#080814] px-5 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[15px] font-medium leading-relaxed text-zinc-400">
            &ldquo;Set it up once and I genuinely forgot I had homework
            for three weeks.&rdquo;
          </p>
          <p className="mt-3 text-[11px] uppercase tracking-widest text-zinc-700">
            Early tester &middot; Year 11
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden border-t border-white/[0.03] px-5 py-24">
        {/* Faint contrail across CTA */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-20 bottom-12 h-[1px] w-[500px] -rotate-[12deg] bg-gradient-to-r from-transparent via-indigo-400/[0.06] to-transparent" />
        </div>
        <div className="relative mx-auto max-w-md text-center">
          <DeltaMark size={28} className="mx-auto mb-6" />
          <h2 className="text-lg font-semibold tracking-tight">
            Stop doing homework.
          </h2>
          <p className="mt-2 text-[13px] text-zinc-600">
            7-day trial. Two minutes to set up. Invite only.
          </p>
          <Link
            href="/register"
            className="mt-7 inline-block rounded-full bg-indigo-500 px-7 py-2.5 text-[13px] font-semibold text-white transition hover:bg-indigo-400"
          >
            Request access
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.03] px-5 py-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between text-[11px] text-zinc-700">
          <div className="flex items-center gap-1.5">
            <DeltaMark size={12} />
            <span>Contrail &copy; {new Date().getFullYear()}</span>
          </div>
          <div className="flex gap-5">
            <Link href="/status" className="transition hover:text-zinc-500">
              Status
            </Link>
            <Link href="#" className="transition hover:text-zinc-500">
              Privacy
            </Link>
            <Link href="#" className="transition hover:text-zinc-500">
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ── Components ────────────────────────────────────── */

function AltStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <div className="font-mono text-xl font-bold tracking-tight text-zinc-200">
        {value}
      </div>
      <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-zinc-600">
        {label}
      </div>
    </div>
  );
}

function EngineCard({
  code,
  name,
  desc,
  stat,
}: {
  code: string;
  name: string;
  desc: string;
  stat: string;
}) {
  return (
    <div className="group rounded-xl border border-white/[0.04] bg-[#0a0a14] p-5 transition hover:border-indigo-500/10 hover:bg-[#0c0c18]">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[10px] tracking-wider text-indigo-400/40">
            {code}
          </span>
          <h3 className="text-[14px] font-medium">{name}</h3>
        </div>
        <span className="rounded-full bg-white/[0.04] px-2.5 py-0.5 text-[10px] text-zinc-500">
          {stat}
        </span>
      </div>
      <p className="text-[13px] leading-relaxed text-zinc-500">{desc}</p>
    </div>
  );
}

function FlightStep({
  n,
  title,
  desc,
}: {
  n: string;
  title: string;
  desc: string;
}) {
  return (
    <li className="flex gap-5 pl-1">
      <span className="relative z-10 mt-0.5 flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-[#080814] font-mono text-[10px] font-semibold text-indigo-400/50">
        {n}
      </span>
      <div>
        <h3 className="mb-1 text-[14px] font-medium">{title}</h3>
        <p className="text-[13px] leading-relaxed text-zinc-500">{desc}</p>
      </div>
    </li>
  );
}

function TierCard({
  name,
  callsign,
  price,
  period,
  items,
  accent,
}: {
  name: string;
  callsign: string;
  price: string;
  period: string;
  items: string[];
  accent?: boolean;
}) {
  return (
    <div
      className={`flex flex-col rounded-xl border p-5 ${
        accent
          ? "border-indigo-500/15 bg-indigo-500/[0.03]"
          : "border-white/[0.04] bg-[#0a0a14]"
      }`}
    >
      <div className="mb-3 flex items-center gap-2">
        <span className="font-mono text-[10px] tracking-wider text-indigo-400/30">
          {callsign}
        </span>
        <h3 className="text-[14px] font-medium">{name}</h3>
      </div>
      <div className="mb-4">
        <span className="text-2xl font-bold">{price}</span>
        <span className="ml-1 text-[12px] text-zinc-600">{period}</span>
      </div>
      <ul className="mb-5 flex-1 space-y-2">
        {items.map((item) => (
          <li
            key={item}
            className="flex items-start gap-2 text-[13px] text-zinc-500"
          >
            <span
              className={`mt-1.5 h-1 w-1 flex-shrink-0 rounded-full ${
                accent ? "bg-indigo-400/50" : "bg-zinc-700"
              }`}
            />
            {item}
          </li>
        ))}
      </ul>
      <Link
        href="/register"
        className={`block rounded-full py-2 text-center text-[13px] font-medium transition ${
          accent
            ? "bg-indigo-500 text-white hover:bg-indigo-400"
            : "border border-white/[0.06] text-zinc-500 hover:border-white/[0.1] hover:text-zinc-300"
        }`}
      >
        Start trial
      </Link>
    </div>
  );
}
