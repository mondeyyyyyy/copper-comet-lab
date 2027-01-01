"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ContrailLogo } from "@/components/logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Invalid email or password");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <div className="flex justify-center">
            <ContrailLogo size="lg" />
          </div>
          <p className="mt-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Sign in to your account
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="border-2 border-destructive p-3 font-mono text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="email" className="font-mono text-xs font-bold uppercase tracking-wide">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="flex h-10 w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background"
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="password" className="font-mono text-xs font-bold uppercase tracking-wide">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="flex h-10 w-full border-2 border-foreground bg-background px-3 py-2 font-mono text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground focus:ring-offset-2 focus:ring-offset-background"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full border-2 border-foreground bg-foreground px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-wide text-background transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="relative flex items-center py-2">
          <div className="flex-grow border-t border-border" />
          <span className="mx-3 font-mono text-xs text-muted-foreground">or</span>
          <div className="flex-grow border-t border-border" />
        </div>

        <button
          onClick={() => signIn("discord", { callbackUrl: "/dashboard" })}
          className="w-full border-2 border-border px-4 py-2.5 font-mono text-sm font-bold uppercase tracking-wide text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background"
        >
          sign in with discord
        </button>

        <div className="space-y-2 text-center font-mono text-xs text-muted-foreground">
          <p>
            <Link href="/reset" className="text-foreground underline underline-offset-4">
              Forgot password?
            </Link>
          </p>
          <p>
            No account?{" "}
            <Link href="/register" className="font-bold text-foreground underline underline-offset-4">
              Register
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
