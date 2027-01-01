"use client";

export function StatSkeleton() {
  return (
    <div className="border-2 border-foreground/20 p-4 animate-pulse">
      <div className="h-3 w-16 bg-foreground/10" />
      <div className="mt-2 h-6 w-24 bg-foreground/10" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="border-2 border-foreground bg-background p-6 space-y-3">
      <div className="h-4 w-32 bg-foreground/10 animate-pulse" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3 animate-pulse" style={{ animationDelay: `${i * 100}ms` }}>
          <div className="h-8 flex-1 border border-foreground/10 bg-foreground/5" />
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="border-2 border-foreground/20 p-6 animate-pulse space-y-3">
      <div className="h-4 w-40 bg-foreground/10" />
      <div className="h-3 w-full bg-foreground/5" />
      <div className="h-3 w-3/4 bg-foreground/5" />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="animate-pulse">
        <div className="h-7 w-48 bg-foreground/10" />
        <div className="mt-2 h-4 w-32 bg-foreground/5" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <StatSkeleton key={i} />
        ))}
      </div>
      <TableSkeleton rows={5} />
    </div>
  );
}
