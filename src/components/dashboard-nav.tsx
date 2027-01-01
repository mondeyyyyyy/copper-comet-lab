"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState, useEffect, useRef } from "react";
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

const navGroups = [
  {
    label: "MAIN",
    items: [
      { href: "/dashboard", label: "OVERVIEW" },
      { href: "/dashboard/accounts", label: "ACCOUNTS" },
      { href: "/dashboard/jobs", label: "JOBS" },
      { href: "/dashboard/schedules", label: "SCHEDULES" },
    ],
  },
  {
    label: "TOOLS",
    items: [
      { href: "/dashboard/solver", label: "SOLVER" },
      { href: "/dashboard/papers", label: "PAPERS" },
      { href: "/dashboard/revision", label: "REVISION" },
      { href: "/dashboard/classroom", label: "CLASSROOM" },
    ],
  },
  {
    label: "MORE",
    items: [
      { href: "/dashboard/history", label: "HISTORY" },
      { href: "/dashboard/calendar", label: "CALENDAR" },
      { href: "/dashboard/progress", label: "PROGRESS" },
      { href: "/dashboard/activity", label: "ACTIVITY" },
      { href: "/dashboard/referrals", label: "REFERRALS" },
      { href: "/dashboard/payments", label: "PAYMENTS" },
      { href: "/dashboard/changelog", label: "CHANGELOG" },
      { href: "/dashboard/settings", label: "SETTINGS" },
      { href: "/dashboard/help", label: "HELP" },
    ],
  },
];

const allItems = navGroups.flatMap((g) => g.items);

export function DashboardNav({ user, isAdmin }: DashboardNavProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setSearchQuery("");
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  useEffect(() => {
    if (searchOpen && searchRef.current) searchRef.current.focus();
  }, [searchOpen]);

  const filteredItems = searchQuery
    ? allItems.filter((i) => i.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : allItems;

  return (
    <>
      <nav className="border-b-2 border-foreground bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Top bar */}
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
              <button
                onClick={() => setSearchOpen(true)}
                className="hidden sm:flex items-center gap-2 border border-foreground/20 px-3 py-1 font-mono text-xs text-muted-foreground hover:border-foreground transition-colors"
              >
                SEARCH
                <kbd className="border border-foreground/20 px-1 py-0.5 text-[10px]">⌘K</kbd>
              </button>

              <span className="border-2 border-foreground px-2 py-0.5 font-mono text-xs font-bold uppercase">
                {user.tier}
              </span>

              <ThemeToggle />

              <a
                href={process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:block font-mono text-xs uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
              >
                Discord
              </a>

              <button
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="hidden sm:block font-mono text-xs uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
              >
                Sign out
              </button>

              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="sm:hidden flex flex-col gap-1 p-1"
                aria-label="Menu"
              >
                <span className={`block h-0.5 w-5 bg-foreground transition-transform ${mobileOpen ? "rotate-45 translate-y-1.5" : ""}`} />
                <span className={`block h-0.5 w-5 bg-foreground transition-opacity ${mobileOpen ? "opacity-0" : ""}`} />
                <span className={`block h-0.5 w-5 bg-foreground transition-transform ${mobileOpen ? "-rotate-45 -translate-y-1.5" : ""}`} />
              </button>
            </div>
          </div>

          {/* Desktop nav — grouped with dividers */}
          <div className="hidden sm:flex items-center gap-0 overflow-x-auto border-t border-foreground/20 pb-0">
            {navGroups.map((group, gi) => (
              <div key={group.label} className="flex items-center">
                {gi > 0 && <span className="mx-1 h-4 w-px bg-foreground/20" />}
                {group.items.map((item) => {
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
              </div>
            ))}
            {isAdmin && (
              <>
                <span className="mx-1 h-4 w-px bg-foreground/20" />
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
              </>
            )}
          </div>
        </div>

        {/* Mobile nav panel */}
        {mobileOpen && (
          <div className="sm:hidden border-t-2 border-foreground bg-background">
            <div className="px-4 py-4 space-y-4">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {group.items.map((item) => {
                      const active = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={`px-3 py-2 font-mono text-xs ${
                            active
                              ? "bg-foreground text-background font-bold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 font-mono text-xs text-muted-foreground hover:text-foreground"
                >
                  ADMIN
                </Link>
              )}
              <div className="flex gap-3 border-t border-foreground/20 pt-3">
                <a
                  href={process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs uppercase text-muted-foreground hover:text-foreground"
                >
                  Discord
                </a>
                <button
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="font-mono text-xs uppercase text-muted-foreground hover:text-foreground"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Ctrl+K search overlay */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[20vh]" onClick={() => { setSearchOpen(false); setSearchQuery(""); }}>
          <div className="fixed inset-0 bg-background/80" />
          <div
            className="relative z-10 w-full max-w-md border-2 border-foreground bg-background shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center border-b-2 border-foreground px-4">
              <span className="font-mono text-xs text-muted-foreground mr-2">→</span>
              <input
                ref={searchRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="search pages..."
                className="flex-1 bg-transparent py-3 font-mono text-sm outline-none placeholder:text-muted-foreground"
              />
              <kbd className="border border-foreground/20 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">ESC</kbd>
            </div>
            <div className="max-h-64 overflow-y-auto">
              {filteredItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => { setSearchOpen(false); setSearchQuery(""); }}
                    className={`block px-4 py-2.5 font-mono text-xs transition-colors ${
                      active ? "bg-foreground text-background font-bold" : "text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {filteredItems.length === 0 && (
                <p className="px-4 py-3 font-mono text-xs text-muted-foreground">nothing found</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
