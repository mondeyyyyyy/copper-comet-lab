"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { TrailMark } from "./logo";
import { ThemeToggle } from "./theme-toggle";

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
  { href: "/dashboard", label: "OVERVIEW" },
  { href: "/dashboard/accounts", label: "ACCOUNTS" },
  { href: "/dashboard/jobs", label: "JOBS" },
  { href: "/dashboard/schedules", label: "SCHEDULES" },
  { href: "/dashboard/solver", label: "SOLVER" },
  { href: "/dashboard/papers", label: "PAPERS" },
  { href: "/dashboard/calendar", label: "CALENDAR" },
  { href: "/dashboard/report", label: "REPORT" },
  { href: "/dashboard/classroom", label: "CLASSROOM" },
  { href: "/dashboard/activity", label: "ACTIVITY" },
  { href: "/dashboard/payments", label: "PAYMENTS" },
  { href: "/dashboard/settings", label: "SETTINGS" },
];

export function DashboardNav({ user, isAdmin }: DashboardNavProps) {
  const pathname = usePathname();

  return (
    <nav className="border-b-2 border-foreground bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2">
              <TrailMark size={24} />
              <span className="font-mono text-sm font-bold uppercase tracking-widest">
                Contrail
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-4">
            <span className="border-2 border-foreground px-2 py-0.5 font-mono text-xs font-bold uppercase">
              {user.tier}
            </span>

            <ThemeToggle />

            <Link
              href="/redeem"
              className="font-mono text-xs uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
            >
              Redeem
            </Link>

            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="font-mono text-xs uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign out
            </button>
          </div>
        </div>

        <div className="flex items-center gap-0 overflow-x-auto border-t border-foreground/20 pb-0">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`border-b-2 px-3 py-2 font-mono text-xs tracking-wide transition-colors ${
                  active
                    ? "border-foreground font-bold text-foreground"
                    : "border-transparent text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          {isAdmin && (
            <Link
              href="/admin"
              className={`border-b-2 px-3 py-2 font-mono text-xs tracking-wide transition-colors ${
                pathname.startsWith("/admin")
                  ? "border-foreground font-bold text-foreground"
                  : "border-transparent text-muted-foreground hover:border-foreground/40 hover:text-foreground"
              }`}
            >
              ADMIN
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
