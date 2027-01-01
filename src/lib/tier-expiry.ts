import { db } from "./db";
import { notifyRoleSync } from "./discord-webhook";

export async function expireUsers() {
  const now = new Date();

  const expiring = await db.user.findMany({
    where: { tier: { not: "EXPIRED" }, tierExpiresAt: { lt: now } },
    select: { id: true, discordId: true },
  });

  if (expiring.length === 0) return 0;

  const result = await db.user.updateMany({
    where: { id: { in: expiring.map((u) => u.id) } },
    data: { tier: "EXPIRED" },
  });

  for (const user of expiring) {
    if (user.discordId) {
      notifyRoleSync(user.discordId, "EXPIRED").catch(() => {});
    }
  }

  return result.count;
}
