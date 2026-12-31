import Link from "next/link";
import { DeltaMark } from "@/components/logo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090b] text-white">
      {/* Nav */}
      <nav className="border-b border-white/5">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2.5">
              <DeltaMark size={22} />
              <span className="text-[15px] font-semibold tracking-tight">
                Contrail
              </span>
            </Link>
            <div className="hidden items-center gap-6 sm:flex">
              <Link
                href="#features"
                className="text-sm text-zinc-500 transition hover:text-zinc-300"
              >
                Features
              </Link>
              <Link
                href="#pricing"
                className="text-sm text-zinc-500 transition hover:text-zinc-300"
              >
                Pricing
              </Link>
              <Link
                href="/status"
                className="text-sm text-zinc-500 transition hover:text-zinc-300"
              >
                Status
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm text-zinc-400 transition hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
            >
              Get started
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="px-6 pb-20 pt-24 text-center sm:pt-32">
        <div className="mx-auto max-w-3xl">
          <div className="mb-8 flex justify-center">
            <DeltaMark size={56} />
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            Your homework,{" "}
            <span className="text-indigo-400">handled.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-zinc-500 sm:text-lg">
            Automated homework completion across 17 school platforms. Set a
            schedule, forget about it. Contrail works while you don&apos;t.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="w-full rounded-lg bg-indigo-500 px-8 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 sm:w-auto"
            >
              Start free trial
            </Link>
            <Link
              href="#features"
              className="w-full rounded-lg border border-zinc-800 px-8 py-3 text-sm font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-white sm:w-auto"
            >
              See how it works
            </Link>
          </div>
          <p className="mt-4 text-xs text-zinc-600">
            7 days free. No payment required to start.
          </p>
        </div>
      </section>

      {/* Stats */}
      <section className="border-y border-white/5 bg-[#0c0c0f]">
        <div className="mx-auto grid max-w-4xl grid-cols-2 gap-8 px-6 py-12 sm:grid-cols-4">
          <Stat value="17" label="Platforms" accent />
          <Stat value="99.2%" label="Accuracy" />
          <Stat value="4,200+" label="Hours saved" />
          <Stat value="<2min" label="Avg completion" />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="px-6 py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="mb-4 text-center text-2xl font-bold tracking-tight sm:text-3xl">
            Done before you wake up.
          </h2>
          <p className="mx-auto mb-16 max-w-lg text-center text-sm text-zinc-500">
            Four engines working together so you never touch homework again.
          </p>
          <div className="grid gap-6 sm:grid-cols-2">
            <FeatureCard
              title="Platform Engine"
              description="Sparx Maths, Bedrock, MathsWatch, Tassomai, Dr Frost, and 12 more. Full automation with smart accuracy, realistic timing, and anti-detection built in."
              tag="17 platforms"
            />
            <FeatureCard
              title="Classroom Agent"
              description="Scans your Google Classroom, learns your writing style from past work, generates drafts that pass AI detection. Review and submit — or let it handle everything."
              tag="AI-powered"
            />
            <FeatureCard
              title="Photo Solver"
              description="Snap a photo of any question. Get the answer with full working in seconds. Works for maths, science, english — anything."
              tag="Instant"
            />
            <FeatureCard
              title="Past Paper Vault"
              description="Every GCSE past paper from AQA, Edexcel, OCR, WJEC. AI-solved with full worked solutions. Search by topic. Predict what's coming next."
              tag="Revision"
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-t border-white/5 bg-[#0c0c0f] px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-12 text-center text-2xl font-bold tracking-tight">
            Three steps. That&apos;s it.
          </h2>
          <div className="grid gap-8 sm:grid-cols-3">
            <Step num="01" title="Connect" desc="Add your school platform logins. Encrypted and stored securely." />
            <Step num="02" title="Configure" desc="Set your accuracy range, timing preferences, and weekly schedule." />
            <Step num="03" title="Forget" desc="Contrail handles everything automatically. Check the dashboard if you're curious." />
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <h2 className="mb-4 text-center text-2xl font-bold tracking-tight">
            Simple pricing
          </h2>
          <p className="mx-auto mb-12 max-w-md text-center text-sm text-zinc-500">
            Start with a 7-day Pro trial. Pick a plan when you&apos;re ready.
          </p>
          <div className="grid gap-6 sm:grid-cols-2">
            <PricingCard
              name="Basic"
              price="£5"
              period="/month"
              features={[
                "8 platforms",
                "Unlimited tasks",
                "On-demand + request-based",
                "AI Solver (10/day)",
                "Homework calendar",
              ]}
            />
            <PricingCard
              name="Pro"
              price="£10"
              period="/month"
              features={[
                "All 17 platforms",
                "Unlimited tasks",
                "Weekly scheduling",
                "Classroom Agent",
                "Past Paper Vault",
                "AI Solver (50/day)",
                "Priority queue + Rush mode",
                "Score history matching",
              ]}
              highlighted
            />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-white/5 bg-[#0c0c0f] px-6 py-20 text-center">
        <div className="mx-auto max-w-md">
          <div className="mb-6 flex justify-center">
            <DeltaMark size={32} />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            Stop doing homework.
          </h2>
          <p className="mt-3 text-sm text-zinc-500">
            7-day Pro trial. Set up in under 2 minutes.
          </p>
          <Link
            href="/register"
            className="mt-6 inline-block rounded-lg bg-indigo-500 px-8 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            Get started free
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 px-6 py-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-2">
            <DeltaMark size={16} />
            <span className="text-xs text-zinc-600">
              Contrail &copy; {new Date().getFullYear()}
            </span>
          </div>
          <div className="flex gap-6">
            <Link
              href="/status"
              className="text-xs text-zinc-600 transition hover:text-zinc-400"
            >
              Status
            </Link>
            <Link
              href="#"
              className="text-xs text-zinc-600 transition hover:text-zinc-400"
            >
              Privacy
            </Link>
            <Link
              href="#"
              className="text-xs text-zinc-600 transition hover:text-zinc-400"
            >
              Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Stat({
  value,
  label,
  accent,
}: {
  value: string;
  label: string;
  accent?: boolean;
}) {
  return (
    <div className="text-center">
      <div
        className={`text-2xl font-bold sm:text-3xl ${
          accent ? "text-indigo-400" : ""
        }`}
      >
        {value}
      </div>
      <div className="mt-1 text-xs uppercase tracking-wider text-zinc-600">
        {label}
      </div>
    </div>
  );
}

function FeatureCard({
  title,
  description,
  tag,
}: {
  title: string;
  description: string;
  tag: string;
}) {
  return (
    <div className="rounded-xl border border-white/5 bg-[#0c0c0f] p-6">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold">{title}</h3>
        <span className="rounded-md bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-400">
          {tag}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-zinc-500">{description}</p>
    </div>
  );
}

function Step({ num, title, desc }: { num: string; title: string; desc: string }) {
  return (
    <div className="text-center">
      <div className="mb-3 text-3xl font-bold text-indigo-500/30">{num}</div>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <p className="text-sm text-zinc-500">{desc}</p>
    </div>
  );
}

function PricingCard({
  name,
  price,
  period,
  features,
  highlighted,
}: {
  name: string;
  price: string;
  period: string;
  features: string[];
  highlighted?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-6 ${
        highlighted
          ? "border-indigo-500/30 bg-indigo-500/5"
          : "border-white/5 bg-[#0c0c0f]"
      }`}
    >
      <div className="mb-4">
        <h3 className="text-lg font-semibold">{name}</h3>
        <div className="mt-2">
          <span className="text-3xl font-bold">{price}</span>
          <span className="text-sm text-zinc-500">{period}</span>
        </div>
      </div>
      <ul className="mb-6 space-y-2.5">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-sm text-zinc-400">
            <svg
              className={`mt-0.5 h-4 w-4 flex-shrink-0 ${
                highlighted ? "text-indigo-400" : "text-zinc-600"
              }`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
            {f}
          </li>
        ))}
      </ul>
      <Link
        href="/register"
        className={`block w-full rounded-lg py-2.5 text-center text-sm font-medium transition ${
          highlighted
            ? "bg-indigo-500 text-white hover:bg-indigo-400"
            : "border border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-white"
        }`}
      >
        Start trial
      </Link>
    </div>
  );
}
