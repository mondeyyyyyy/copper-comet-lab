export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex gap-1.5">
        <div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "0ms" }} />
        <div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "150ms" }} />
        <div className="h-2 w-8 animate-pulse bg-foreground" style={{ animationDelay: "300ms" }} />
      </div>
    </div>
  );
}
