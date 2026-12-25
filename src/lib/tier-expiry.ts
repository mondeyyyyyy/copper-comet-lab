import { db } from "./db";

export async function expireUsers() {
  const now = new Date();

  const result = await db.user.updateMany({
    where: {
      tier: { not: "EXPIRED" },
      tierExpiresAt: { lt: now },
    },
    data: {
      tier: "EXPIRED",
    },
  });

  return result.count;
}
