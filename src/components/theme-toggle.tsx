"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="w-8 h-8" />;

  const cycle = () => {
    if (theme === "light") setTheme("dark");
    else if (theme === "dark") setTheme("system");
    else setTheme("light");
  };

  return (
    <button
      onClick={cycle}
      className="border-2 border-border w-8 h-8 flex items-center justify-center hover:bg-primary hover:text-primary-foreground transition-all duration-200"
      aria-label="Toggle theme"
      title={theme === "system" ? "Auto (system)" : theme === "dark" ? "Dark" : "Light"}
    >
      {theme === "dark" ? (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="7" cy="7" r="3" />
          <path d="M7 1v1M7 12v1M1 7h1M12 7h1M2.8 2.8l.7.7M10.5 10.5l.7.7M11.2 2.8l-.7.7M3.5 10.5l-.7.7" />
        </svg>
      ) : theme === "system" ? (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="2" y="3" width="10" height="7" rx="1" />
          <path d="M5 12h4" />
          <path d="M7 10v2" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
          <path d="M7.5 1C4.2 1 1.5 3.7 1.5 7s2.7 6 6 6c1.5 0 2.9-.6 4-1.5-0.5.1-1 .2-1.5.2-3.3 0-6-2.7-6-6 0-1.8.8-3.4 2-4.5C6.3 1.1 6.9 1 7.5 1z" />
        </svg>
      )}
    </button>
  );
}
