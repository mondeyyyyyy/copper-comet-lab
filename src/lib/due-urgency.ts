export type Urgency = "OVERDUE" | "TODAY" | "TOMORROW" | "THIS_WEEK" | "LATER";

export function getUrgency(dueDate: string | Date | null): Urgency {
  if (!dueDate) return "LATER";
  const now = new Date();
  const due = new Date(dueDate);
  const diffMs = due.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);

  if (diffHours < 0) return "OVERDUE";
  if (diffHours < 24) return "TODAY";
  if (diffHours < 48) return "TOMORROW";
  if (diffHours < 168) return "THIS_WEEK";
  return "LATER";
}

export const urgencyStyles: Record<Urgency, string> = {
  OVERDUE: "border-red-700 bg-red-700/10 text-red-700 dark:border-red-500 dark:text-red-500",
  TODAY: "border-amber-700 bg-amber-700/10 text-amber-700 dark:border-amber-400 dark:text-amber-400",
  TOMORROW: "border-amber-600/70 text-amber-600 dark:border-amber-500/70 dark:text-amber-500",
  THIS_WEEK: "border-border text-foreground",
  LATER: "border-border text-muted-foreground",
};

export const urgencyLabels: Record<Urgency, string> = {
  OVERDUE: "OVERDUE",
  TODAY: "DUE TODAY",
  TOMORROW: "DUE TOMORROW",
  THIS_WEEK: "THIS WEEK",
  LATER: "LATER",
};
