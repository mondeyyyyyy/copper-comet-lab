import Link from "next/link";
import { DeltaMark } from "@/components/logo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-white antialiased">
      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b border-white/[0.04] bg-[#09090b]/80 backdrop-blur-xl">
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
              className="rounded-full bg-indigo-500 px-4 py-1.5 text-[13px] font-medium text-white transition hover:bg-indigo-400"
            >
              Try free
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden px-5 pb-28 pt-20 sm:pt-28">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(99,102,241,0.08),transparent)]" />
        <div className="relative mx-auto max-w-2xl">
          <p className="mb-5 text-[13px] font-medium uppercase tracking-[0.2em] text-indigo-400/70">
            Invite only
          </p>
          <h1 className="text-[2.75rem] font-bold leading-[1.1] tracking-tight sm:text-[3.5rem]">
            Your homework,
            <br />
            <span className="text-indigo-400">handled.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-zinc-500">
            Automates 17 school platforms. Scans Google Classroom. Solves
            questions from photos. Works overnight, done by morning.
          </p>
          <div className="mt-8 flex items-center gap-4">
            <Link
              href="/register"
              className="rounded-full bg-indigo-500 px-6 py-2.5 text-[13px] font-semibold text-white transition hover:bg-indigo-400"
            >
              Start 7-day trial
            </Link>
            <Link
              href="#how"
              className="text-[13px] text-zinc-500 underline decoration-zinc-700 underline-offset-4 transition hover:text-zinc-300 hover:decoration-zinc-500"
            >
              How it works
            </Link>
          </div>
        </div>
      </section>

      {/* What it does */}
      <section className="border-t border-white/[0.04] px-5 py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="mb-3 text-xl font-semibold tracking-tight">
            Four engines. Zero effort.
          </h2>
          <p className="mb-12 max-w-sm text-[13px] leading-relaxed text-zinc-600">
            Each one handles a different kind of schoolwork. They share context
            so nothing falls through.
          </p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card
              label="Platform Engine"
              text="Sparx, Bedrock, MathsWatch, Tassomai, Dr Frost and 12 more. Realistic timing, smart accuracy ranges, anti-detection."
              note="17 platforms"
            />
            <Card
              label="Classroom Agent"
              text="Reads your Google Classroom. Learns your writing style from past submissions. Generates drafts that pass humanisation checks."
              note="Style-matched"
            />
            <Card
              label="Photo Solver"
              text="Snap a question, get the answer with full working. Maths, science, english — anything with a right answer."
              note="Instant"
            />
            <div className="sm:col-span-2 lg:col-span-1">
              <Card
                label="Past Paper Vault"
                text="GCSE and A-level papers from every exam board. AI-solved with worked answers and marking schemes. Search by topic."
                note="AQA · Edexcel · OCR · WJEC · CCEA"
              />
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="how"
        className="border-t border-white/[0.04] bg-[#0b0b0e] px-5 py-20"
      >
        <div className="mx-auto max-w-3xl">
          <h2 className="mb-12 text-xl font-semibold tracking-tight">
            Three steps, then forget about it.
          </h2>
          <ol className="space-y-10">
            <HowStep
              n="1"
              title="Connect your platforms"
              desc="Add your school logins through the dashboard or Discord. Everything's encrypted — we can't read them and neither can anyone else."
            />
            <HowStep
              n="2"
              title="Set your preferences"
              desc="Pick your accuracy range, timing, and schedule. Set it per platform or use one config for everything. Toggle Classroom automation on or off."
            />
            <HowStep
              n="3"
              title="Done before you wake up"
              desc="Contrail runs your tasks overnight on schedule. Check the dashboard if you're curious. Get notified when things complete."
            />
          </ol>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-white/[0.04] px-5 py-20">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-3 text-xl font-semibold tracking-tight">
            Pricing
          </h2>
          <p className="mb-10 text-[13px] text-zinc-600">
            7-day trial included. Pay by bank transfer — no card needed.
          </p>

          <div className="grid gap-4 sm:grid-cols-3">
            <PriceCard
              name="Starter"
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
            <PriceCard
              name="Plus"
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
            <PriceCard
              name="Exam Pass"
              price="£15"
              period="one-off"
              items={[
                "Everything in Plus",
                "2 months access",
                "April – June coverage",
                "Built for exam season",
              ]}
            />
          </div>

          <p className="mt-6 text-center text-[12px] text-zinc-700">
            Need a single task done? £1 per job, any tier.
          </p>
        </div>
      </section>

      {/* Testimonial */}
      <section className="border-t border-white/[0.04] bg-[#0b0b0e] px-5 py-16">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[15px] font-medium text-zinc-400">
            &ldquo;Set it up once and I genuinely forgot I had homework for
            three weeks.&rdquo;
          </p>
          <p className="mt-3 text-[12px] text-zinc-700">
            — early tester, Year 11
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-white/[0.04] px-5 py-20">
        <div className="mx-auto max-w-md text-center">
          <DeltaMark size={28} className="mx-auto mb-5" />
          <h2 className="text-lg font-semibold tracking-tight">
            Stop doing homework.
          </h2>
          <p className="mt-2 text-[13px] text-zinc-600">
            7-day trial. Set up in two minutes. Invite only.
          </p>
          <Link
            href="/register"
            className="mt-6 inline-block rounded-full bg-indigo-500 px-7 py-2.5 text-[13px] font-semibold text-white transition hover:bg-indigo-400"
          >
            Get started
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.04] px-5 py-6">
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

function Card({
  label,
  text,
  note,
}: {
  label: string;
  text: string;
  note: string;
}) {
  return (
    <div className="group rounded-xl border border-white/[0.04] bg-[#0c0c0f] p-5 transition hover:border-white/[0.08]">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[14px] font-medium">{label}</h3>
        <span className="rounded-full bg-indigo-500/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-indigo-400/80">
          {note}
        </span>
      </div>
      <p className="text-[13px] leading-relaxed text-zinc-500">{text}</p>
    </div>
  );
}

function HowStep({
  n,
  title,
  desc,
}: {
  n: string;
  title: string;
  desc: string;
}) {
  return (
    <li className="flex gap-5">
      <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-indigo-500/20 text-[12px] font-semibold text-indigo-400/60">
        {n}
      </span>
      <div>
        <h3 className="mb-1 text-[14px] font-medium">{title}</h3>
        <p className="text-[13px] leading-relaxed text-zinc-500">{desc}</p>
      </div>
    </li>
  );
}

function PriceCard({
  name,
  price,
  period,
  items,
  accent,
}: {
  name: string;
  price: string;
  period: string;
  items: string[];
  accent?: boolean;
}) {
  return (
    <div
      className={`flex flex-col rounded-xl border p-5 ${
        accent
          ? "border-indigo-500/20 bg-indigo-500/[0.03]"
          : "border-white/[0.04] bg-[#0c0c0f]"
      }`}
    >
      <h3 className="text-[14px] font-medium">{name}</h3>
      <div className="mb-4 mt-2">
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
                accent ? "bg-indigo-400/60" : "bg-zinc-700"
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
            : "border border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
        }`}
      >
        Start trial
      </Link>
    </div>
  );
}
