import { db } from "./db";

interface DueWarning {
  userId: string;
  assignmentTitle: string;
  platform: string;
  dueAt: Date;
  hoursLeft: number;
  severity: "urgent" | "soon" | "upcoming";
}

export async function checkDueDates(userId: string): Promise<DueWarning[]> {
  const assignments = await db.classroomAssignment.findMany({
    where: {
      userId,
      status: "PENDING",
      dueDate: { not: null },
    },
    select: { title: true, handoffPlatform: true, dueDate: true },
  });

  const now = new Date();
  const warnings: DueWarning[] = [];

  for (const a of assignments) {
    if (!a.dueDate) continue;
    const hoursLeft = (a.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (hoursLeft <= 0 || hoursLeft > 72) continue;

    warnings.push({
      userId,
      assignmentTitle: a.title,
      platform: a.handoffPlatform ?? "classroom",
      dueAt: a.dueDate,
      hoursLeft: Math.round(hoursLeft),
      severity: hoursLeft <= 6 ? "urgent" : hoursLeft <= 24 ? "soon" : "upcoming",
    });
  }

  return warnings.sort((a, b) => a.hoursLeft - b.hoursLeft);
}

export function formatWarning(w: DueWarning): string {
  const prefix = w.severity === "urgent" ? "yo" : w.severity === "soon" ? "heads up" : "btw";
  const time = w.hoursLeft <= 1 ? "less than an hour" : `${w.hoursLeft}h`;
  return `${prefix} — **${w.assignmentTitle}** is due in ${time}`;
}
