export default function Loading() {
  return (
    <div className="animate-pulse space-y-4 p-6">
      <div className="h-8 w-48 bg-[#1a1a1a]/10 dark:bg-[#f0ede6]/10" />
      <div className="h-4 w-72 bg-[#1a1a1a]/10 dark:bg-[#f0ede6]/10" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-32 bg-[#1a1a1a]/10 dark:bg-[#f0ede6]/10" />
        <div className="h-32 bg-[#1a1a1a]/10 dark:bg-[#f0ede6]/10" />
        <div className="h-32 bg-[#1a1a1a]/10 dark:bg-[#f0ede6]/10" />
      </div>
    </div>
  );
}

