"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";

interface DashboardNavProps {
  user: {
    id: string;
    email: string;
    name?: string | null;
    tier: string;
    tierExpiresAt: string | null;
  };
  isAdmin: boolean;
}

const navItems = [
  { href: "/dashboard", label: "Overview" },
  { href: "/dashboard/accounts", label: "Accounts" },
  { href: "/dashboard/jobs", label: "Jobs" },
  { href: "/dashboard/schedules", label: "Schedules" },
  { href: "/dashboard/solver", label: "Solver" },
  { href: "/dashboard/calendar", label: "Calendar" },
  { href: "/dashboard/report", label: "Report" },
  { href: "/dashboard/papers", label: "Papers" },
  { href: "/dashboard/answers", label: "Answers" },
  { href: "/dashboard/activity", label: "Activity" },
  { href: "/dashboard/changelog", label: "New" },
  { href: "/dashboard/payments", label: "Payments" },
  { href: "/dashboard/settings", label: "Settings" },
];

export function DashboardNav({ user, isAdmin }: DashboardNavProps) {
  const pathname = usePathname();

  const tierColors: Record<string, string> = {
    PLUS: "bg-violet-500/10 text-violet-600 border-violet-500/20",
    STARTER: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    EXAM_PASS: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    TRIAL: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    EXPIRED: "bg-red-500/10 text-red-600 border-red-500/20",
  };

  return (
    <nav className="border-b border-border bg-card">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="text-lg font-bold">
              Contrail
            </Link>

            <div className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm transition-colors",
                    pathname === item.href
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground"
                  )}
                >
                  {item.label}
                </Link>
              ))}
              {isAdmin && (
                <Link
                  href="/admin"
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm transition-colors",
                    pathname.startsWith("/admin")
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground"
                  )}
                >
                  Admin
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                tierColors[user.tier] ?? tierColors.EXPIRED
              )}
            >
              {user.tier}
            </span>

            <Link
              href="/redeem"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Redeem
            </Link>

            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
