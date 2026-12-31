import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { DashboardToggles } from "./dashboard-toggles";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session?.user) redirect("/login");

  const [accountCount, jobStats, activeSchedules, hoursSaved] =
    await Promise.all([
      db.connectedAccount.count({ where: { userId: session.user.id } }),
      db.job.groupBy({
        by: ["status"],
        where: { userId: session.user.id },
        _count: true,
      }),
      db.schedule.count({ where: { userId: session.user.id, enabled: true } }),
      db.job.aggregate({
        where: { userId: session.user.id, status: "COMPLETED" },
        _sum: { hoursSaved: true },
      }),
    ]);

  const totalJobs = jobStats.reduce((sum, s) => sum + s._count, 0);
  const completedJobs =
    jobStats.find((s) => s.status === "COMPLETED")?._count ?? 0;

  const recentJobs = await db.job.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    take: 5,
    include: { account: { select: { platform: true, nickname: true } } },
  });

  const tierEmoji =
    session.user.tier === "PLUS"
      ? "👑"
      : session.user.tier === "STARTER"
        ? "⭐"
        : session.user.tier === "TRIAL"
          ? "🆓"
          : "❌";

  const expiresAt = session.user.tierExpiresAt
    ? new Date(session.user.tierExpiresAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Never";

  const statusConfig: Record<string, { emoji: string; color: string }> = {
    QUEUED: { emoji: "⏳", color: "text-zinc-400" },
    RUNNING: { emoji: "🔄", color: "text-blue-400" },
    COMPLETED: { emoji: "✅", color: "text-green-400" },
    FAILED: { emoji: "❌", color: "text-red-400" },
    PAUSED: { emoji: "⏸️", color: "text-yellow-400" },
    CANCELLED: { emoji: "🚫", color: "text-zinc-500" },
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">📊 Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Welcome back{session.user.name ? `, ${session.user.name}` : ""}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Tier"
          value={`${tierEmoji} ${session.user.tier}`}
          subtitle={`Expires: ${expiresAt}`}
        />
        <StatCard title="Accounts" value={`${accountCount}`} />
        <StatCard title="Schedules" value={`${activeSchedules}`} />
        <StatCard title="Total Jobs" value={`${totalJobs}`} />
        <StatCard title="Completed" value={`${completedJobs}`} />
        <StatCard
          title="Hours Saved"
          value={`${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`}
        />
        <StatCard
          title="Holiday Mode"
          value={session.user.holidayMode ? "🏖️ On" : "Off"}
          highlight={session.user.holidayMode}
        />
        <StatCard
          title="Exam Mode"
          value={session.user.examMode ? "📝 On" : "Off"}
          highlight={session.user.examMode}
        />
      </div>

      <DashboardToggles
        holidayMode={session.user.holidayMode}
        examMode={session.user.examMode}
        classroomEnabled={session.user.classroomEnabled}
      />

      {recentJobs.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-6">
          <h3 className="mb-4 font-semibold">Recent Jobs</h3>
          <div className="space-y-2">
            {recentJobs.map((job) => {
              const cfg = statusConfig[job.status] ?? {
                emoji: "❓",
                color: "text-zinc-400",
              };
              return (
                <div
                  key={job.id}
                  className="flex items-center gap-3 text-sm"
                >
                  <span>{cfg.emoji}</span>
                  <span className="font-medium">
                    {job.account?.platform ?? job.platform}
                  </span>
                  <span className={`${cfg.color}`}>{job.status}</span>
                  {job.progress && typeof job.progress === "object" && "percent" in job.progress && (
                    <ProgressBar percent={(job.progress as { percent?: number }).percent ?? 0} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <QuickAction href="/dashboard/accounts" label="🔗 Add account" />
        <QuickAction href="/dashboard/jobs" label="📋 View jobs" />
        <QuickAction href="/redeem" label="🎟️ Redeem code" />
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtitle,
  highlight,
}: {
  title: string;
  value: string;
  subtitle?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-6 ${
        highlight
          ? "border-indigo-500/30 bg-indigo-500/5"
          : "border-border bg-card"
      }`}
    >
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {subtitle && (
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      )}
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-indigo-500 transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground">{percent}%</span>
    </div>
  );
}

function QuickAction({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="flex items-center justify-center rounded-lg border border-border bg-card px-4 py-3 text-sm font-medium transition-colors hover:bg-accent"
    >
      {label}
    </a>
  );
}
