import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const [accountCount, jobStats, activeSchedules] = await Promise.all([
    db.connectedAccount.count({ where: { userId: session.user.id } }),
    db.job.groupBy({
      by: ["status"],
      where: { userId: session.user.id },
      _count: true,
    }),
    db.schedule.count({ where: { userId: session.user.id, enabled: true } }),
  ]);

  const totalJobs = jobStats.reduce((sum, s) => sum + s._count, 0);
  const completedJobs =
    jobStats.find((s) => s.status === "COMPLETED")?._count ?? 0;
  const runningJobs =
    jobStats.find((s) => s.status === "RUNNING")?._count ?? 0;

  const expiresAt = session.user.tierExpiresAt
    ? new Date(session.user.tierExpiresAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Never";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Welcome back{session.user.name ? `, ${session.user.name}` : ""}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Connected Accounts" value={accountCount} />
        <StatCard title="Total Jobs" value={totalJobs} subtitle={`${runningJobs} running`} />
        <StatCard title="Completed" value={completedJobs} />
        <StatCard title="Active Schedules" value={activeSchedules} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-6">
          <h3 className="font-semibold">Subscription</h3>
          <p className="mt-1 text-2xl font-bold">{session.user.tier}</p>
          <p className="text-sm text-muted-foreground">Expires: {expiresAt}</p>
        </div>

        <div className="rounded-lg border border-border bg-card p-6">
          <h3 className="font-semibold">Quick Actions</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <QuickAction href="/dashboard/accounts" label="Add account" />
            <QuickAction href="/dashboard/jobs" label="View jobs" />
            <QuickAction href="/redeem" label="Redeem code" />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: number;
  subtitle?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {subtitle && (
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      )}
    </div>
  );
}

function QuickAction({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="rounded-md border border-border bg-background px-3 py-1.5 text-sm transition-colors hover:bg-accent"
    >
      {label}
    </a>
  );
}
