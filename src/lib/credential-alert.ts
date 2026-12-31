import { prisma } from "./db";
import { publishJobUpdate } from "./events";

export async function createCredentialAlert(
  userId: string,
  accountId: string,
  platform: string,
  reason: string
): Promise<void> {
  await prisma.credentialAlert.create({
    data: { userId, accountId, platform, reason },
  });

  publishJobUpdate(userId, "credential-alert", {
    status: "FAILED",
    message: `${platform}: ${reason}`,
  });
}

export async function getActiveAlerts(userId: string) {
  return prisma.credentialAlert.findMany({
    where: { userId, resolved: false },
    orderBy: { createdAt: "desc" },
  });
}

export async function resolveAlert(alertId: string): Promise<void> {
  await prisma.credentialAlert.update({
    where: { id: alertId },
    data: { resolved: true },
  });
}

export function detectLoginFailure(error: string): boolean {
  const loginFailPatterns = [
    /invalid.*password/i,
    /incorrect.*credentials/i,
    /authentication.*failed/i,
    /login.*failed/i,
    /unauthorized/i,
    /access.*denied/i,
  ];
  return loginFailPatterns.some((p) => p.test(error));
}
