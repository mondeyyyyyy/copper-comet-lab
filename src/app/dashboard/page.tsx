import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { DashboardToggles } from "./dashboard-toggles";
import { AnnouncementBanner } from "@/components/announcement-banner";
import { CatchUpButton } from "@/components/catch-up-button";
import { UsageMeter } from "@/components/usage-meter";
import { EmergencyStop } from "@/components/emergency-stop";
import { OnboardingWizard } from "@/components/onboarding-wizard";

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

  const expiresAt = session.user.tierExpiresAt
    ? new Date(session.user.tierExpiresAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Never";

  const hasRunningJobs = recentJobs.some((j) => j.status === "RUNNING" || j.status === "QUEUED");

  return (
    <div className="space-y-6">
      {!session.user.onboardingComplete && <OnboardingWizard />}
      <AnnouncementBanner />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-mono text-2xl font-bold uppercase tracking-wide">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Welcome back{session.user.name ? `, ${session.user.name}` : ""}
          </p>
        </div>
        {hasRunningJobs && <EmergencyStop />}
      </div>

      <UsageMeter />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="TIER" value={session.user.tier} subtitle={`Expires: ${expiresAt}`} />
        <StatCard title="ACCOUNTS" value={`${accountCount}`} />
        <StatCard title="SCHEDULES" value={`${activeSchedules}`} />
        <StatCard title="TOTAL JOBS" value={`${totalJobs}`} />
        <StatCard title="COMPLETED" value={`${completedJobs}`} />
        <StatCard
          title="HOURS SAVED"
          value={`${(hoursSaved._sum.hoursSaved ?? 0).toFixed(1)}h`}
        />
        <StatCard
          title="HOLIDAY MODE"
          value={session.user.holidayMode ? "ON" : "OFF"}
          highlight={session.user.holidayMode}
        />
        <StatCard
          title="EXAM MODE"
          value={session.user.examMode ? "ON" : "OFF"}
          highlight={session.user.examMode}
        />
      </div>

      <DashboardToggles
        holidayMode={session.user.holidayMode}
        examMode={session.user.examMode}
        classroomEnabled={session.user.classroomEnabled}
      />

      {recentJobs.length > 0 && (
        <div className="border-2 border-foreground bg-background p-6">
          <h3 className="mb-4 font-mono text-sm font-bold uppercase tracking-wide">
            Recent Jobs
          </h3>
          <div className="space-y-2">
            {recentJobs.map((job) => (
              <div
                key={job.id}
                className="flex items-center gap-3 border border-foreground/20 px-3 py-2 font-mono text-sm"
              >
                <span className="font-bold uppercase">
                  {job.account?.platform ?? job.platform}
                </span>
                <span className={`text-xs uppercase ${
                  job.status === "COMPLETED" ? "text-green-800" :
                  job.status === "FAILED" ? "text-red-800" :
                  job.status === "RUNNING" ? "text-blue-800" :
                  "text-muted-foreground"
                }`}>
                  {job.status}
                </span>
                {job.progress && typeof job.progress === "object" && "percent" in job.progress && (
                  <ProgressBar percent={(job.progress as { percent?: number }).percent ?? 0} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/dashboard/accounts" label="ADD ACCOUNT" />
        <QuickAction href="/dashboard/jobs" label="VIEW JOBS" />
        <QuickAction href="/redeem" label="REDEEM CODE" />
        <CatchUpButton />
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
      className={`border-2 p-4 ${
        highlight
          ? "border-foreground bg-foreground text-background"
          : "border-foreground bg-background"
      }`}
    >
      <p className="font-mono text-xs tracking-widest text-muted-foreground">
        {highlight ? <span className="text-background/60">{title}</span> : title}
      </p>
      <p className="mt-1 font-mono text-xl font-bold">{value}</p>
      {subtitle && (
        <p className={`mt-0.5 font-mono text-xs ${highlight ? "text-background/60" : "text-muted-foreground"}`}>
          {subtitle}
        </p>
      )}
    </div>
  );
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1 w-20 border border-foreground/40 bg-background">
        <div
          className="h-full bg-foreground transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="font-mono text-xs text-muted-foreground">{percent}%</span>
    </div>
  );
}

function QuickAction({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="flex items-center justify-center border-2 border-foreground bg-background px-4 py-3 font-mono text-sm font-bold uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
    >
      {label}
    </a>
  );
}
