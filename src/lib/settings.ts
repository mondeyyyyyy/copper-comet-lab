import { prisma } from "./db";

export type TimePreset =
  | "22s-35s" | "instant" | "quick" | "normal" | "slow"
  | "10min" | "15min" | "20min" | "25min" | "30min" | "35min" | "40min" | "45min" | "50min"
  | "1h" | "1h15" | "1h30" | "2h" | "3h"
  | "custom";

export type MistakeType = "answered_wrong" | "left_unanswered" | "wrong_then_correct";
export type BookworkLevel = "high" | "medium" | "low";

export interface TaskSettings {
  time?: TimePreset;
  customTimeSeconds?: number;
  mistakes?: number;
  mistakesAsPercent?: boolean;
  mistakeType?: MistakeType;
  bookwork?: BookworkLevel;
}

export const TIME_PRESET_LABELS: Record<TimePreset, string> = {
  "22s-35s": "22s to 35s a question",
  "instant": "Instant (0s)",
  "quick": "Quick (10s-35s)",
  "normal": "Normal (30s-1m40s)",
  "slow": "Slow (1m-3m20s)",
  "10min": "About 10 minutes",
  "15min": "About 15 minutes",
  "20min": "About 20 minutes",
  "25min": "About 25 minutes",
  "30min": "About 30 minutes",
  "35min": "About 35 minutes",
  "40min": "About 40 minutes",
  "45min": "About 45 minutes",
  "50min": "About 50 minutes",
  "1h": "About 1 hour",
  "1h15": "About 1h 15m",
  "1h30": "About 1h 30m",
  "2h": "About 2 hours",
  "3h": "About 3 hours",
  "custom": "Custom time",
};

export const TIME_PRESET_SECONDS: Record<Exclude<TimePreset, "custom">, [number, number]> = {
  "22s-35s": [22, 35],
  "instant": [0, 0],
  "quick": [10, 35],
  "normal": [30, 100],
  "slow": [60, 200],
  "10min": [600, 600],
  "15min": [900, 900],
  "20min": [1200, 1200],
  "25min": [1500, 1500],
  "30min": [1800, 1800],
  "35min": [2100, 2100],
  "40min": [2400, 2400],
  "45min": [2700, 2700],
  "50min": [3000, 3000],
  "1h": [3600, 3600],
  "1h15": [4500, 4500],
  "1h30": [5400, 5400],
  "2h": [7200, 7200],
  "3h": [10800, 10800],
};

export const MISTAKE_LABELS: Record<MistakeType, string> = {
  answered_wrong: "Answered wrong (loses the mark)",
  left_unanswered: "Left unanswered (loses the mark)",
  wrong_then_correct: "Answered wrong then correct (keeps the mark)",
};

export const BOOKWORK_LABELS: Record<BookworkLevel, string> = {
  high: "High (every check right)",
  medium: "Medium (about half right)",
  low: "Low (every check wrong)",
};

export interface PlatformSettingsData {
  taskSettings?: TaskSettings;
  accuracy?: { min: number; max: number };
  timing?: { minDelay: number; maxDelay: number; submissionWindow?: { start: string; end: string } };
  maths?: { skipBookworkCheck: boolean; independentLearning: boolean; targetXP?: number };
  reader?: { pagesPerSession?: number; speed?: string };
  science?: { skipExplanations: boolean };
  proxy?: { enabled: boolean; region?: string };
  antiDetection?: { scoreMatching: boolean; conflictDetection: boolean; humanizedTiming: boolean; smartRetries: boolean };
}

const GLOBAL_DEFAULTS: PlatformSettingsData = {
  taskSettings: {
    time: "22s-35s",
    mistakes: 0,
    mistakesAsPercent: false,
    mistakeType: "answered_wrong",
    bookwork: "low",
  },
  accuracy: { min: 85, max: 95 },
  timing: { minDelay: 2000, maxDelay: 8000, submissionWindow: { start: "15:00", end: "21:00" } },
  maths: { skipBookworkCheck: false, independentLearning: false },
  reader: { speed: "medium" },
  science: { skipExplanations: false },
  proxy: { enabled: true },
  antiDetection: { scoreMatching: true, conflictDetection: true, humanizedTiming: true, smartRetries: true },
};

function deepMerge(base: Record<string, unknown>, override: Record<string, unknown>): Record<string, unknown> {
  const result = { ...base };
  for (const key of Object.keys(override)) {
    if (override[key] !== undefined && override[key] !== null) {
      if (typeof override[key] === "object" && !Array.isArray(override[key]) && typeof base[key] === "object" && !Array.isArray(base[key])) {
        result[key] = deepMerge(base[key] as Record<string, unknown>, override[key] as Record<string, unknown>);
      } else {
        result[key] = override[key];
      }
    }
  }
  return result;
}

export async function getResolvedSettings(
  userId: string,
  platform?: string,
  accountId?: string,
  scheduleId?: string
): Promise<PlatformSettingsData> {
  const layers = await prisma.platformSettings.findMany({
    where: {
      userId,
      OR: [
        { scope: "GLOBAL", platform: null },
        ...(platform ? [{ scope: "PLATFORM" as const, platform }] : []),
        ...(accountId ? [{ scope: "ACCOUNT" as const, scopeId: accountId }] : []),
        ...(scheduleId ? [{ scope: "SCHEDULE" as const, scopeId: scheduleId }] : []),
      ],
    },
    orderBy: { scope: "asc" },
  });

  let resolved = { ...GLOBAL_DEFAULTS } as Record<string, unknown>;

  const scopeOrder = ["GLOBAL", "PLATFORM", "ACCOUNT", "SCHEDULE"];
  const sorted = layers.sort((a: { scope: string }, b: { scope: string }) => scopeOrder.indexOf(a.scope) - scopeOrder.indexOf(b.scope));

  for (const layer of sorted) {
    resolved = deepMerge(resolved, layer.data as Record<string, unknown>);
  }

  return resolved as PlatformSettingsData;
}

export async function upsertSettings(
  userId: string,
  scope: "GLOBAL" | "PLATFORM" | "ACCOUNT" | "SCHEDULE",
  data: Partial<PlatformSettingsData>,
  platform?: string,
  scopeId?: string
) {
  const existing = await prisma.platformSettings.findFirst({
    where: {
      userId,
      platform: platform ?? null,
      scope,
      scopeId: scopeId ?? null,
    },
  });

  if (existing) {
    return prisma.platformSettings.update({
      where: { id: existing.id },
      data: { data: data as object },
    });
  }

  return prisma.platformSettings.create({
    data: {
      userId,
      platform: platform ?? null,
      scope,
      scopeId: scopeId ?? null,
      data: data as object,
    },
  });
}

export { GLOBAL_DEFAULTS };
