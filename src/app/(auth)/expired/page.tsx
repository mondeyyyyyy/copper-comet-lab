"use client";

import { signOut } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ExpiredPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contrail</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Your subscription has expired
          </p>
        </div>

        <div className="rounded-md border border-border bg-card p-6 space-y-4">
          <p className="text-sm text-muted-foreground">
            Your trial or subscription has ended. Redeem an access code to continue using Contrail.
          </p>

          <Link href="/redeem">
            <Button className="w-full">Redeem access code</Button>
          </Link>
        </div>

        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
