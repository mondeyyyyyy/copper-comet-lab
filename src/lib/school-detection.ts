import { db } from "./db";

export async function getUsersFromSameSchool(userId: string, platform: string): Promise<string[]> {
  const userAccounts = await db.connectedAccount.findMany({
    where: { userId, platform },
    select: { settingsOverrides: true },
  });

  if (userAccounts.length === 0) return [];

  const schoolIds = userAccounts
    .map((a) => {
      const overrides = a.settingsOverrides as Record<string, string> | null;
      return overrides?.schoolId ?? null;
    })
    .filter(Boolean) as string[];

  if (schoolIds.length === 0) return [];

  const allAccounts = await db.connectedAccount.findMany({
    where: {
      platform,
      userId: { not: userId },
    },
    select: { userId: true, settingsOverrides: true },
  });

  const sameSchool = allAccounts.filter((a) => {
    const overrides = a.settingsOverrides as Record<string, string> | null;
    return overrides?.schoolId && schoolIds.includes(overrides.schoolId);
  });

  return Array.from(new Set(sameSchool.map((a) => a.userId)));
}

export function shouldIncreaseVariation(sameSchoolCount: number): boolean {
  return sameSchoolCount >= 1;
}

export function getVariationLevel(sameSchoolCount: number): "normal" | "high" | "max" {
  if (sameSchoolCount >= 3) return "max";
  if (sameSchoolCount >= 1) return "high";
  return "normal";
}
