export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.0.0",
    date: "2027-01-13",
    title: "Launch",
    items: [
      "Dashboard with platform management",
      "Automated homework across 17 platforms",
      "Encrypted credential vault",
      "Weekly schedules with smart timing",
      "Live job progress via SSE",
      "Access code tier system",
      "Admin panel with capacity monitoring",
    ],
  },
  {
    version: "1.1.0",
    date: "2027-01-20",
    title: "Anti-Detection Suite",
    items: [
      "Score history matching",
      "Submission timing randomization",
      "Residential proxy rotation",
      "Conflict detection",
      "School hours awareness",
      "Account health checks",
    ],
  },
  {
    version: "1.2.0",
    date: "2027-01-27",
    title: "Calendar & Reports",
    items: [
      "Homework calendar with due date tracking",
      "iCal feed for Google Calendar",
      "Weekly report with hours saved",
      "Platform task picker",
      "Data export (GDPR)",
    ],
  },
];
