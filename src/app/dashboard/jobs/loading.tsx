import { TableSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="animate-pulse bg-foreground/10 h-6 w-24" />
        <div className="animate-pulse bg-foreground/10 h-8 w-32" />
      </div>
      <TableSkeleton rows={6} />
    </div>
  );
}
