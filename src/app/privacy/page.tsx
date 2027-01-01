import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#f0ede6] px-6 py-16 font-[family-name:var(--font-space-grotesk)] dark:bg-[#0f0f0f] dark:text-[#f0ede6]">
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-8 font-[family-name:var(--font-space-mono)] text-3xl font-bold uppercase">
          Privacy Policy
        </h1>

        <div className="space-y-6 text-sm leading-relaxed">
          <p className="text-xs uppercase tracking-wider opacity-60">Last updated: January 2027</p>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">What we collect</h2>
            <p>When you sign up we store your email address, a hashed version of your password, and your Discord ID if you link it. We also store your year group, exam board preference, and any writing style samples you submit.</p>
            <p className="mt-2">If you use the platform automation feature, we store encrypted versions of your school platform credentials. These are encrypted with AES-256-GCM using a key derived from your account. We cannot read them.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">What we do with it</h2>
            <p>Your data is used to run the service. We do not sell your data. We do not share it with third parties except where needed to provide the service (e.g. sending your credentials to your school platform to complete homework on your behalf).</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Cookies</h2>
            <p>We use a session cookie to keep you logged in. No tracking cookies, no analytics cookies, no third-party cookies.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Device fingerprinting</h2>
            <p>We collect a device fingerprint (screen size, timezone, browser) to prevent account sharing. We store a hash of this, not the raw data. Maximum 3 devices per account.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Data retention</h2>
            <p>Your data is kept for as long as your account exists. If you delete your account, everything is removed within 30 days. Completed job logs are kept for 90 days then deleted.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Your rights</h2>
            <p>You can export all your data from the settings page. You can delete your account at any time. If you want anything else, message us on Discord.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Age</h2>
            <p>This service is intended for secondary school and sixth form students in the UK. If you are under 13, you should not use this service without a parent or guardian being aware.</p>
          </section>

          <section>
            <h2 className="mb-2 font-[family-name:var(--font-space-mono)] text-lg font-bold uppercase">Contact</h2>
            <p>Questions about your data? Message us in the Discord server.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
