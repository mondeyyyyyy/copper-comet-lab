import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-sm">
        <p className="mb-1 font-mono text-8xl font-bold tracking-tighter">404</p>
        <p className="mb-8 font-mono text-sm text-muted-foreground">yeah that doesnt exist</p>
        <Link href="/dashboard" className="inline-block border-2 border-foreground px-5 py-2.5 font-mono text-xs font-bold uppercase hover:bg-foreground hover:text-background transition-colors">
          go back
        </Link>
      </div>
    </div>
  );
}
