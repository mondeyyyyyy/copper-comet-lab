import { prisma } from "./db";

export interface PlatformSettingsData {
  accuracy?: { min: number; max: number };
  timing?: { minDelay: number; maxDelay: number; submissionWindow?: { start: string; end: string } };
  maths?: { skipBookworkCheck: boolean; independentLearning: boolean; targetXP?: number };
  reader?: { pagesPerSession?: number; speed?: string };
  science?: { skipExplanations: boolean };
  proxy?: { enabled: boolean; region?: string };
  antiDetection?: { scoreMatching: boolean; conflictDetection: boolean; humanizedTiming: boolean; smartRetries: boolean };
}

const GLOBAL_DEFAULTS: PlatformSettingsData = {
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
