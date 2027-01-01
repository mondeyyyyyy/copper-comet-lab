"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-sm">
        <p className="mb-1 font-mono text-4xl font-bold tracking-tighter">something broke</p>
        <p className="mb-8 font-mono text-sm text-muted-foreground">not on you dw, just try again</p>
        <div className="flex gap-3">
          <button onClick={reset} className="border-2 border-foreground px-5 py-2.5 font-mono text-xs font-bold uppercase hover:bg-foreground hover:text-background transition-colors">
            retry
          </button>
          <a href="/dashboard" className="border-2 border-muted px-5 py-2.5 font-mono text-xs font-bold uppercase text-muted-foreground hover:border-foreground hover:text-foreground transition-colors">
            dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
