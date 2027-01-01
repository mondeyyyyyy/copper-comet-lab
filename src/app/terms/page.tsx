import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#f0ede6] px-6 py-16 font-[family-name:var(--font-space-grotesk)] dark:bg-[#0f0f0f] dark:text-[#f0ede6]">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-8 font-[family-name:var(--font-space-mono)] text-3xl font-bold uppercase">
          Terms of Service
        </h1>

        <div className="space-y-6 text-sm leading-relaxed">
          <p className="text-xs uppercase tracking-wider opacity-60">Last updated: January 2027</p>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">The basics</h2>
            <p>Contrail is a homework automation tool. By using it, you agree to these terms. If you do not agree, do not use the service.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Your account</h2>
            <p>One account per person. Do not share your account or let others use it. We track devices to enforce this, and accounts caught sharing will be suspended without refund.</p>
            <p className="mt-2">You are responsible for keeping your login details safe. If someone else gets into your account, that is on you.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Platform credentials</h2>
            <p>If you use platform automation, you give us your school platform login details. We encrypt these and only use them to complete homework on your behalf. We are not responsible if your school detects unusual activity on your account. Use at your own risk.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Payments</h2>
            <p>Payments are made via bank transfer. Once payment is confirmed and your access code is activated, there are no refunds. If we are unable to provide the service (e.g. extended downtime), we will extend your subscription by the affected period.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">What you can not do</h2>
            <ul className="mt-2 list-inside list-disc space-y-1">
              <li>Resell, redistribute, or share access codes</li>
              <li>Use the service to harass, spam, or abuse others</li>
              <li>Attempt to reverse engineer, exploit, or attack the service</li>
              <li>Create multiple accounts to bypass limits</li>
              <li>Use automated tools to interact with the service beyond what we provide</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Service availability</h2>
            <p>We do our best to keep things running, but we do not guarantee 100% uptime. Homework platforms go down, APIs have limits, things break. We will not be liable for missed deadlines caused by service outages.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Termination</h2>
            <p>We can suspend or terminate your account at any time if you break these terms. You can delete your account whenever you want from the settings page.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Liability</h2>
            <p>Contrail is provided as-is. We are not responsible for any consequences of using this service, including but not limited to academic penalties, account suspensions on school platforms, or incorrect homework submissions. You use this service at your own risk.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Changes</h2>
            <p>We may update these terms. If we do, we will post an announcement. Continued use after changes means you accept the new terms.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
