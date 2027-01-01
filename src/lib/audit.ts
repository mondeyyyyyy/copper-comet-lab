import { db } from "./db";

export async function auditLog(adminId: string, action: string, target?: string, details?: Record<string, unknown>) {
  await db.auditLog.create({
    data: { adminId, action, target, details: details ? JSON.parse(JSON.stringify(details)) : undefined },
  });
}
