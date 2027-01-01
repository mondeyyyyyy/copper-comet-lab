import Link from "next/link";
import { TrailMark } from "@/components/logo";
import { isExamSeason } from "@/lib/exam-season";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contrail - Done before you wake up",
  description: "Homework automation for UK students. GCSE and A-Level past papers, AI solver, and more.",
  openGraph: {
    title: "Contrail",
    description: "Done before you wake up.",
    type: "website",
    url: "https://contrail.uk",
  },
};

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f0ede6] text-[#1a1a1a] dark:bg-[#0f0f0f] dark:text-[#f0ede6] antialiased selection:bg-[#1a1a1a]/10 dark:selection:bg-[#f0ede6]/10" style={{ fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      {/* Nav */}
      <nav className="border-b-2 border-[#1a1a1a] dark:border-[#3a3a3a]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-2">
            <TrailMark size={28} />
            <span className="text-[15px] font-bold uppercase tracking-[0.04em]">
              Contrail
            </span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="text-[12px] uppercase tracking-[0.06em] text-[#999] transition hover:text-[#1a1a1a]"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="bg-[#1a1a1a] dark:bg-[#f0ede6] px-4 py-2 text-[12px] font-medium uppercase tracking-[0.06em] text-[#f0ede6] dark:text-[#0f0f0f] transition hover:bg-[#333] dark:hover:bg-[#ddd]"
            >
              Request access
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="border-b-2 border-[#1a1a1a] dark:border-[#3a3a3a] px-5 py-20 sm:py-28">
        <div className="mx-auto max-w-4xl">
          <p className="mb-6 text-[10px] font-medium uppercase tracking-[0.2em] text-[#aaa]" style={{ fontFamily: "'Space Mono', monospace" }}>
            Invite only
          </p>
          <h1 className="text-[2.5rem] font-bold leading-[1.05] tracking-tight sm:text-[3.5rem]">
            Done before
            <br />
            you wake up.
          </h1>
          <p className="mt-6 max-w-md text-[14px] leading-relaxed text-[#888]">
            your homework gets done while you sleep.
            17 platforms. google classroom. photo solver.
            set it up once and stop thinking about it.
          </p>
          <div className="mt-10 flex items-center gap-5">
            <Link
              href="/register"
              className="border-2 border-[#1a1a1a] dark:border-[#f0ede6] bg-[#1a1a1a] dark:bg-[#f0ede6] px-6 py-2.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#f0ede6] dark:text-[#0f0f0f] transition hover:bg-[#333] dark:hover:bg-[#ddd]"
            >
              Start 7-day trial
            </Link>
            <Link
              href="#how"
              className="text-[12px] uppercase tracking-[0.06em] text-[#aaa] transition hover:text-[#1a1a1a]"
            >
              How it works
            </Link>
          </div>
        </div>
      </section>

      {/* Engines, 2x2 grid */}
      <section className="border-b-2 border-[#1a1a1a] dark:border-[#3a3a3a]">
        <div className="mx-auto max-w-4xl px-5 py-16">
          <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#aaa]" style={{ fontFamily: "'Space Mono', monospace" }}>
            Systems
          </p>
          <h2 className="mb-12 text-xl font-bold uppercase tracking-tight">
            Four engines.
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2">
            <EngineCard
              code="ENG-01"
              name="Platform Engine"
              desc="sparx, bedrock, mathswatch, tassomai, dr frost and 12 more. smart timing, accuracy control, stays under the radar."
              border="border-b-2 sm:border-b-2 sm:border-r-2"
            />
            <EngineCard
              code="ENG-02"
              name="Classroom Agent"
              desc="scans your google classroom. learns how you write. fills in templates, matches your formatting. review it or let it submit."
              border="border-b-2"
            />
            <EngineCard
              code="ENG-03"
              name="Photo Solver"
              desc="take a photo of any question. full working and answer back in seconds. maths, science, english, whatever."
              border="sm:border-r-2 border-b-2 sm:border-b-0"
            />
            <EngineCard
              code="ENG-04"
              name="Past Paper Vault"
              desc="every ks3, gcse and a-level paper going. all boards. solved with marking schemes. search by topic, predict whats coming up."
              border=""
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-b-2 border-[#1a1a1a] dark:border-[#3a3a3a] bg-[#1a1a1a] dark:bg-[#171717] text-[#f0ede6] px-5 py-16">
        <div className="mx-auto max-w-4xl">
          <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#666]" style={{ fontFamily: "'Space Mono', monospace" }}>
            Flight plan
          </p>
          <h2 className="mb-14 text-xl font-bold uppercase tracking-tight">
            Three steps.
          </h2>

          <div className="grid gap-12 sm:grid-cols-3 sm:gap-8">
            <FlightStep
              n="01"
              title="Connect"
              desc="add your school logins through the dashboard or discord. encrypted. nobody can see them."
            />
            <FlightStep
              n="02"
              title="Configure"
              desc="set your accuracy range, timing, weekly schedule. per-platform or one config for everything. toggle what you want."
            />
            <FlightStep
              n="03"
              title="Autopilot"
              desc="contrail runs overnight on schedule. check the dashboard if you want. you get pinged when its done."
            />
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-b-2 border-[#1a1a1a] dark:border-[#3a3a3a] px-5 py-16">
        <div className="mx-auto max-w-4xl">
          <p className="mb-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#aaa]" style={{ fontFamily: "'Space Mono', monospace" }}>
            Pricing
          </p>
          <h2 className="mb-3 text-xl font-bold uppercase tracking-tight">
            Pick your tier.
          </h2>
          <p className="mb-12 text-[13px] text-[#999]">
            7-day trial. bank transfer, no card needed.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3">
            <TierCard
              name="Starter"
              price="£5"
              period="/mo"
              items={[
                "Classroom agent",
                "AI Solver (10/day)",
                "Full past paper vault",
                "Marking schemes",
                "Exam predictor",
              ]}
              border="border-2 border-[#1a1a1a]"
            />
            <TierCard
              name="Plus"
              price="£10"
              period="/mo"
              accent
              items={[
                "Everything in Starter",
                "Platform automation (3/day)",
                "Unlimited solver",
                "Weekly scheduling",
                "Rush mode",
                "Revision tools",
                "Custom themes",
                "Priority queue",
              ]}
              border="border-2 border-[#1a1a1a] sm:border-l-0"
            />
            {isExamSeason() && (
              <TierCard
                name="Exam Pass"
                price="£15"
                period="one-off"
                items={[
                  "Everything in Plus",
                  "2 months access",
                  "April – June window",
                  "Exam season coverage",
                ]}
                border="border-2 border-[#1a1a1a] sm:border-l-0 border-t-0 sm:border-t-2"
              />
            )}
          </div>

          <p className="mt-5 text-center text-[11px] text-[#aaa]">
            one-off jobs going for £1 each, any tier. refer a mate and get £2 off your next month.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="border-b-2 border-[#1a1a1a] dark:border-[#3a3a3a] px-5 py-20">
        <div className="mx-auto max-w-md text-center">
          <TrailMark size={48} className="mx-auto mb-6 text-[#1a1a1a]" />
          <h2 className="text-xl font-bold uppercase tracking-tight">
            Stop doing homework.
          </h2>
          <p className="mt-2 text-[13px] text-[#999]">
            7-day trial. two minutes to set up. invite only.
          </p>
          <Link
            href="/register"
            className="mt-8 inline-block border-2 border-[#1a1a1a] dark:border-[#f0ede6] bg-[#1a1a1a] dark:bg-[#f0ede6] px-7 py-2.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#f0ede6] dark:text-[#0f0f0f] transition hover:bg-[#333] dark:hover:bg-[#ddd]"
          >
            Request access
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="px-5 py-5">
        <div className="mx-auto flex max-w-4xl items-center justify-between text-[11px] text-[#aaa]">
          <div className="flex items-center gap-2">
            <TrailMark size={16} className="text-[#aaa]" />
            <span>Contrail &copy; {new Date().getFullYear()}</span>
          </div>
          <div className="flex gap-5">
            <Link href="/status" className="transition hover:text-[#1a1a1a]">
              Status
            </Link>
            <Link href="/privacy" className="transition hover:text-[#1a1a1a]">
              Privacy
            </Link>
            <Link href="/privacy" className="transition hover:text-[#1a1a1a]">
              Terms
            </Link>
            <a href={process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "#"} target="_blank" rel="noopener noreferrer" className="transition hover:text-[#1a1a1a]">
              Discord
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ── Components ────────────────────────────────────── */

function EngineCard({
  code,
  name,
  desc,
  border,
}: {
  code: string;
  name: string;
  desc: string;
  border: string;
}) {
  return (
    <div className={`border-[#1a1a1a] dark:border-[#3a3a3a] p-6 ${border}`}>
      <span className="text-[10px] tracking-[0.1em] text-[#bbb] dark:text-[#666]" style={{ fontFamily: "'Space Mono', monospace" }}>
        {code}
      </span>
      <h3 className="mt-2 text-[14px] font-bold uppercase tracking-[0.02em]">
        {name}
      </h3>
      <p className="mt-2 text-[13px] leading-relaxed text-[#888] dark:text-[#999]">{desc}</p>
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
    <div>
      <span className="text-[10px] tracking-[0.1em] text-[#555]" style={{ fontFamily: "'Space Mono', monospace" }}>
        {n}
      </span>
      <h3 className="mt-2 text-[16px] font-bold uppercase tracking-[0.02em]">
        {title}
      </h3>
      <p className="mt-2 text-[13px] leading-relaxed text-[#777]">{desc}</p>
    </div>
  );
}

function TierCard({
  name,
  price,
  period,
  items,
  accent,
  border,
}: {
  name: string;
  price: string;
  period: string;
  items: string[];
  accent?: boolean;
  border: string;
}) {
  return (
    <div
      className={`flex flex-col p-5 ${border} ${
        accent ? "bg-[#1a1a1a] dark:bg-[#f0ede6] text-[#f0ede6] dark:text-[#0f0f0f]" : "dark:border-[#3a3a3a]"
      }`}
    >
      <h3 className="text-[14px] font-bold uppercase tracking-[0.04em]">
        {name}
      </h3>
      <div className="mt-3 mb-4">
        <span className="text-2xl font-bold">{price}</span>
        <span className={`ml-1 text-[12px] ${accent ? "text-[#888] dark:text-[#666]" : "text-[#999]"}`}>{period}</span>
      </div>
      <ul className="mb-5 flex-1 space-y-2">
        {items.map((item) => (
          <li
            key={item}
            className={`flex items-start gap-2 text-[13px] ${accent ? "text-[#ccc] dark:text-[#555]" : "text-[#888] dark:text-[#999]"}`}
          >
            <span
              className={`mt-1.5 h-1 w-1 flex-shrink-0 ${accent ? "bg-[#f0ede6] dark:bg-[#0f0f0f]" : "bg-[#1a1a1a] dark:bg-[#f0ede6]"}`}
            />
            {item}
          </li>
        ))}
      </ul>
      <Link
        href="/register"
        className={`block py-2 text-center text-[12px] font-bold uppercase tracking-[0.06em] transition ${
          accent
            ? "border-2 border-[#f0ede6] dark:border-[#0f0f0f] text-[#f0ede6] dark:text-[#0f0f0f] hover:bg-[#f0ede6] dark:hover:bg-[#0f0f0f] hover:text-[#1a1a1a] dark:hover:text-[#f0ede6]"
            : "border-2 border-[#1a1a1a] dark:border-[#f0ede6] text-[#1a1a1a] dark:text-[#f0ede6] hover:bg-[#1a1a1a] dark:hover:bg-[#f0ede6] hover:text-[#f0ede6] dark:hover:text-[#0f0f0f]"
        }`}
      >
        Start trial
      </Link>
    </div>
  );
}
