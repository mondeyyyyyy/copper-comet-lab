"use client";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md border-2 border-[#1a1a1a] bg-white p-8 dark:border-[#f0ede6] dark:bg-[#1a1a1a]">
        <h2 className="font-[family-name:var(--font-space-mono)] text-xl font-bold uppercase">
          Something broke
        </h2>
        <p className="mt-2 text-sm opacity-70">
          {error.message || "An unexpected error occurred."}
        </p>
        <button
          onClick={reset}
          className="mt-6 border-2 border-[#1a1a1a] px-6 py-2 font-[family-name:var(--font-space-mono)] text-sm font-bold uppercase transition hover:bg-[#1a1a1a] hover:text-[#f0ede6] dark:border-[#f0ede6] dark:hover:bg-[#f0ede6] dark:hover:text-[#1a1a1a]"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
