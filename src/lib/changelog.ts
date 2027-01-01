export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.5.0",
    date: "2027-02-10",
    title: "Discord Menus & Dark Mode",
    items: [
      "interactive button menus in discord DMs — no commands needed",
      "quick run from DMs with account picker dropdown",
      "automated morning reports, job notifications, due date warnings",
      "dark mode across website and discord",
      "ctrl+K search for quick page navigation",
      "mobile hamburger menu with grouped sections",
      "past paper vault expanded — 5000+ papers across all boards",
    ],
  },
  {
    version: "1.4.0",
    date: "2027-02-03",
    title: "Classroom Engine",
    items: [
      "google classroom integration with auto-typing",
      "style matching — pulls writing samples per subject",
      "attachment scanning and template filling",
      "platform handoff for matching assignments",
      "adjustable SPaG settings per user",
      "answers differ between users automatically",
    ],
  },
  {
    version: "1.3.0",
    date: "2027-01-27",
    title: "Revision Tools",
    items: [
      "AI flashcard generator by subject and topic",
      "past paper search with marking schemes",
      "grade predictor using exam board boundaries",
      "revision quiz mode with instant feedback",
      "exam countdown timer",
    ],
  },
  {
    version: "1.2.0",
    date: "2027-01-20",
    title: "Calendar & Reports",
    items: [
      "homework calendar with due date tracking",
      "iCal feed for google calendar",
      "weekly report with hours saved",
      "platform task picker",
      "data export",
    ],
  },
  {
    version: "1.1.0",
    date: "2027-01-15",
    title: "Anti-Detection",
    items: [
      "score history matching",
      "submission timing randomization",
      "proxy rotation",
      "conflict detection",
      "school hours awareness",
      "account health checks",
    ],
  },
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
];
