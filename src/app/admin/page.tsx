import { db } from "@/lib/db";

export default async function AdminPage() {
  const [userCount, jobCount, activeUsers, revenue, recentJobs, capacityStats] =
    await Promise.all([
      db.user.count(),
      db.job.count(),
      db.user.count({
        where: { tier: { not: "EXPIRED" } },
      }),
      db.user.groupBy({
        by: ["tier"],
        _count: true,
      }),
      db.job.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          user: { select: { email: true, name: true } },
          account: { select: { platform: true } },
        },
      }),
      db.connectedAccount.groupBy({
        by: ["platform"],
        _count: true,
        orderBy: { _count: { platform: "desc" } },
      }),
    ]);

  const tierBreakdown = revenue.reduce(
    (acc, r) => ({ ...acc, [r.tier]: r._count }),
    {} as Record<string, number>
  );

  const totalAccounts = capacityStats.reduce((sum, s) => sum + s._count, 0);
  const totalSchedules = await db.schedule.count({ where: { enabled: true } });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Admin Panel</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Users" value={userCount} />
        <StatCard title="Active Users" value={activeUsers} />
        <StatCard title="Total Jobs" value={jobCount} />
        <StatCard title="Active Schedules" value={totalSchedules} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-6">
          <h3 className="font-semibold">Tier Breakdown</h3>
          <div className="mt-3 space-y-2">
            {Object.entries(tierBreakdown).map(([tier, count]) => (
              <div key={tier} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{tier}</span>
                <span className="font-medium">{count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-6">
          <h3 className="font-semibold">Capacity</h3>
          <div className="mt-3 space-y-2">
            <CapacityBar label="Connected accounts" used={totalAccounts} max={999} />
            <CapacityBar label="Active schedules" used={totalSchedules} max={46} />
            <div className="mt-2 text-xs text-muted-foreground">
              Schedule slots: {totalSchedules}/46 — {totalSchedules >= 40 ? "⚠️ Running low!" : "OK"}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <h3 className="font-semibold">Platform Usage</h3>
        <div className="mt-3 space-y-1">
          {capacityStats.map((s) => (
            <div key={s.platform} className="flex justify-between text-sm">
              <span className="text-muted-foreground">{s.platform}</span>
              <span className="font-medium">{s._count} accounts</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <h3 className="font-semibold">Recent Jobs</h3>
        <div className="mt-3 space-y-2">
          {recentJobs.map((job) => (
            <div
              key={job.id}
              className="flex items-center justify-between text-sm"
            >
              <div>
                <span className="font-medium">
                  {job.user.name || job.user.email}
                </span>
                <span className="mx-2 text-muted-foreground">·</span>
                <span className="text-muted-foreground">
                  {job.account.platform}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-xs ${
                    job.status === "COMPLETED"
                      ? "bg-green-500/10 text-green-500"
                      : job.status === "RUNNING"
                      ? "bg-blue-500/10 text-blue-500"
                      : job.status === "FAILED"
                      ? "bg-red-500/10 text-red-500"
                      : "bg-gray-500/10 text-gray-400"
                  }`}
                >
                  {job.status}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(job.createdAt).toLocaleString("en-GB")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
    </div>
  );
}

function CapacityBar({
  label,
  used,
  max,
}: {
  label: string;
  used: number;
  max: number;
}) {
  const pct = Math.min((used / max) * 100, 100);
  const color =
    pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-yellow-500" : "bg-green-500";

  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span>
          {used}/{max}
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full ${color} transition-all`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
