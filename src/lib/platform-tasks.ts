export interface PlatformTask {
  id: string;
  label: string;
  description?: string;
}

const PLATFORM_TASKS: Record<string, PlatformTask[]> = {
  sparx_maths: [
    { id: "all", label: "All Tasks" },
    { id: "compulsory", label: "Compulsory", description: "Required homework tasks" },
    { id: "xp", label: "XP Boost", description: "Extra XP tasks" },
    { id: "target", label: "Target", description: "Target-level tasks" },
  ],
  sparx_reader: [
    { id: "all", label: "All Tasks" },
    { id: "srpq", label: "SRP Questions", description: "Sparx Reader Practice questions" },
  ],
  sparx_science: [
    { id: "all", label: "All Tasks" },
    { id: "compulsory", label: "Compulsory", description: "Required homework" },
    { id: "il", label: "Independent Learning", description: "Choose your own topics" },
  ],
  bedrock: [
    { id: "all", label: "All Tasks" },
    { id: "vocabulary", label: "Vocabulary", description: "Vocabulary ladder tasks" },
    { id: "grammar", label: "Grammar", description: "Grammar tasks" },
  ],
  mathswatch: [
    { id: "all", label: "All Tasks" },
    { id: "overdue", label: "Overdue Only", description: "Only overdue assignments" },
    { id: "thisweek", label: "This Week", description: "Assignments due this week" },
  ],
  tassomai: [
    { id: "all", label: "All Tasks" },
    { id: "daily", label: "Daily Goal", description: "Complete daily goal only" },
  ],
  century: [
    { id: "all", label: "All Tasks" },
    { id: "assigned", label: "Assigned Only", description: "Teacher-assigned tasks" },
    { id: "recommended", label: "Recommended", description: "AI-recommended tasks" },
  ],
  educake: [
    { id: "all", label: "All Tasks" },
    { id: "overdue", label: "Overdue Only", description: "Only overdue quizzes" },
  ],
  drfrost: [
    { id: "all", label: "All Tasks" },
    { id: "homework", label: "Homework", description: "Set homework only" },
    { id: "practice", label: "Practice", description: "Practice tasks" },
  ],
  seneca: [
    { id: "all", label: "All Tasks" },
    { id: "assigned", label: "Assigned", description: "Teacher-assigned courses" },
  ],
  hegarty: [
    { id: "all", label: "All Tasks" },
    { id: "memri", label: "MemRi", description: "Memory tasks" },
    { id: "fix", label: "Fix Up 5", description: "Fix-up tasks" },
  ],
};

export function getTasksForPlatform(platform: string): PlatformTask[] {
  return PLATFORM_TASKS[platform] ?? [{ id: "all", label: "All Tasks" }];
}

export function isValidTask(platform: string, taskId: string): boolean {
  const tasks = getTasksForPlatform(platform);
  return tasks.some((t) => t.id === taskId);
}
