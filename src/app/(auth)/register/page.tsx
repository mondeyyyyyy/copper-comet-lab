"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ContrailLogo } from "@/components/logo";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    setLoading(true);

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      setLoading(false);
      setError(data.error || "Registration failed");
      return;
    }

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Account created but could not sign in automatically");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  const inputClass = "flex h-10 w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <div className="flex justify-center">
            <ContrailLogo size="lg" />
          </div>
          <p className="mt-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Create your account
          </p>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            7-day trial included
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="border-2 border-destructive p-3 font-mono text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="name" className="font-mono text-xs font-bold uppercase tracking-wide">
              Name
            </label>
            <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Optional" />
          </div>

          <div className="space-y-1">
            <label htmlFor="email" className="font-mono text-xs font-bold uppercase tracking-wide">
              Email
            </label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={inputClass} placeholder="you@example.com" />
          </div>

          <div className="space-y-1">
            <label htmlFor="password" className="font-mono text-xs font-bold uppercase tracking-wide">
              Password
            </label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className={inputClass} placeholder="Min 8 characters" />
          </div>

          <div className="space-y-1">
            <label htmlFor="confirm" className="font-mono text-xs font-bold uppercase tracking-wide">
              Confirm Password
            </label>
            <input id="confirm" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required className={inputClass} />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full border-2 border-foreground bg-foreground px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="text-center font-mono text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-bold text-foreground underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
