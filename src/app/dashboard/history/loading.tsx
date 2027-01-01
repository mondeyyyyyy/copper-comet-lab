import { TableSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="animate-pulse bg-foreground/10 h-6 w-28" />
      <TableSkeleton rows={8} />
    </div>
  );
}
