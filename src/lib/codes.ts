import { randomBytes } from "crypto";
import { db } from "./db";
import { Tier } from "@prisma/client";

export function generateCode(): string {
  return randomBytes(6).toString("hex").toUpperCase();
}

export async function createAccessCode(params: {
  tier: "STARTER" | "PLUS";
  durationDays: number;
  type?: "STANDARD" | "SEASONAL" | "CREDIT";
  maxUses?: number;
  createdBy: string;
}) {
  const code = generateCode();

  return db.accessCode.create({
    data: {
      code,
      tier: params.tier as Tier,
      durationDays: params.durationDays,
      type: params.type ?? "STANDARD",
      maxUses: params.maxUses ?? 1,
      uses: 0,
      createdBy: params.createdBy,
    },
  });
}

export async function redeemCode(code: string, userId: string) {
  const accessCode = await db.accessCode.findUnique({
    where: { code: code.toUpperCase().trim() },
  });

  if (!accessCode) {
    return { success: false, error: "Invalid code" } as const;
  }

  if (accessCode.uses >= accessCode.maxUses) {
    return { success: false, error: "Code has been fully redeemed" } as const;
  }

  if (accessCode.expiresAt && accessCode.expiresAt < new Date()) {
    return { success: false, error: "Code has expired" } as const;
  }

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) {
    return { success: false, error: "User not found" } as const;
  }

  const now = new Date();
  let newExpiry: Date;

  if (
    user.tier !== "EXPIRED" &&
    user.tierExpiresAt &&
    user.tierExpiresAt > now
  ) {
    newExpiry = new Date(user.tierExpiresAt);
  } else {
    newExpiry = new Date(now);
  }
  newExpiry.setDate(newExpiry.getDate() + accessCode.durationDays);

  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: {
        tier: accessCode.tier,
        tierExpiresAt: newExpiry,
      },
    }),
    db.accessCode.update({
      where: { id: accessCode.id },
      data: {
        uses: { increment: 1 },
        redeemedBy: { connect: { id: userId } },
        redeemedAt: now,
      },
    }),
    db.activityLog.create({
      data: {
        userId,
        action: "CODE_REDEEMED",
        details: {
          code: accessCode.code,
          tier: accessCode.tier,
          durationDays: accessCode.durationDays,
          newExpiry: newExpiry.toISOString(),
        },
      },
    }),
  ]);

  return {
    success: true,
    tier: accessCode.tier,
    expiresAt: newExpiry,
  } as const;
}

export async function createBulkCodes(params: {
  tier: "STARTER" | "PLUS";
  durationDays: number;
  count: number;
  createdBy: string;
}) {
  const codes = Array.from({ length: params.count }, () => ({
    code: generateCode(),
    tier: params.tier as Tier,
    durationDays: params.durationDays,
    type: "STANDARD" as const,
    maxUses: 1,
    uses: 0,
    createdBy: params.createdBy,
  }));

  await db.accessCode.createMany({ data: codes });
  return codes.map((c) => c.code);
}
