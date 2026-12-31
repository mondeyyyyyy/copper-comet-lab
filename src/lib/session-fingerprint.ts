import { prisma } from "./db";

const MAX_DEVICES_PER_USER = 3;

export async function checkFingerprint(
  userId: string,
  fingerprint: string,
  userAgent?: string,
  ip?: string
): Promise<{ allowed: boolean; deviceCount: number; isNew: boolean }> {
  const existing = await prisma.sessionFingerprint.findUnique({
    where: { userId_fingerprint: { userId, fingerprint } },
  });

  if (existing) {
    await prisma.sessionFingerprint.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date(), userAgent, ip },
    });
    const count = await prisma.sessionFingerprint.count({ where: { userId } });
    return { allowed: true, deviceCount: count, isNew: false };
  }

  const count = await prisma.sessionFingerprint.count({ where: { userId } });

  if (count >= MAX_DEVICES_PER_USER) {
    return { allowed: false, deviceCount: count, isNew: true };
  }

  await prisma.sessionFingerprint.create({
    data: { userId, fingerprint, userAgent, ip },
  });

  return { allowed: true, deviceCount: count + 1, isNew: true };
}

export async function getUserDevices(userId: string) {
  return prisma.sessionFingerprint.findMany({
    where: { userId },
    orderBy: { lastSeenAt: "desc" },
  });
}

export async function flagSharingAbuse(userId: string): Promise<boolean> {
  const devices = await prisma.sessionFingerprint.findMany({
    where: { userId },
    orderBy: { lastSeenAt: "desc" },
  });

  if (devices.length <= MAX_DEVICES_PER_USER) return false;

  const recentIps = new Set(devices.map((d) => d.ip).filter(Boolean));
  return recentIps.size > MAX_DEVICES_PER_USER;
}
