import { db } from "./db";
import { encrypt, decrypt } from "./crypto";
import { isValidPlatform, type PlatformKey } from "./platforms";

export async function addAccount(params: {
  userId: string;
  platform: PlatformKey;
  username: string;
  password: string;
  nickname?: string;
}) {
  if (!isValidPlatform(params.platform)) {
    throw new Error(`Invalid platform: ${params.platform}`);
  }

  const existing = await db.connectedAccount.findUnique({
    where: {
      userId_platform: {
        userId: params.userId,
        platform: params.platform,
      },
    },
  });

  if (existing) {
    throw new Error("You already have an account for this platform");
  }

  const encryptedUsername = encrypt(params.username, params.userId);
  const encryptedPassword = encrypt(params.password, params.userId);

  return db.connectedAccount.create({
    data: {
      userId: params.userId,
      platform: params.platform,
      encryptedUsername: encryptedUsername,
      encryptedPassword: encryptedPassword,
      nickname: params.nickname || null,
    },
  });
}

export async function getAccounts(userId: string) {
  const accounts = await db.connectedAccount.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });

  return accounts.map((acc) => ({
    id: acc.id,
    platform: acc.platform,
    nickname: acc.nickname,
    username: decrypt(acc.encryptedUsername, userId),
    lastUsedAt: acc.lastUsedAt,
    createdAt: acc.createdAt,
  }));
}

export async function getAccountCredentials(accountId: string, userId: string) {
  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId },
  });

  if (!account) {
    throw new Error("Account not found");
  }

  return {
    platform: account.platform as PlatformKey,
    username: decrypt(account.encryptedUsername, userId),
    password: decrypt(account.encryptedPassword, userId),
  };
}

export async function updateAccount(params: {
  accountId: string;
  userId: string;
  password?: string;
  nickname?: string;
}) {
  const account = await db.connectedAccount.findFirst({
    where: { id: params.accountId, userId: params.userId },
  });

  if (!account) {
    throw new Error("Account not found");
  }

  const data: Record<string, string | null> = {};

  if (params.password !== undefined) {
    data.encryptedPassword = encrypt(params.password, params.userId);
  }

  if (params.nickname !== undefined) {
    data.nickname = params.nickname || null;
  }

  return db.connectedAccount.update({
    where: { id: params.accountId },
    data,
  });
}

export async function removeAccount(accountId: string, userId: string) {
  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId },
  });

  if (!account) {
    throw new Error("Account not found");
  }

  return db.connectedAccount.delete({ where: { id: accountId } });
}

export function getPlatformLimit(tier: string): number {
  switch (tier) {
    case "PLUS":
    case "EXAM_PASS":
      return 17;
    case "STARTER":
    case "TRIAL":
      return 0;
    default:
      return 0;
  }
}

export function getDailyJobLimit(tier: string): number {
  switch (tier) {
    case "PLUS":
    case "EXAM_PASS":
      return 3;
    case "STARTER":
    case "TRIAL":
      return 0;
    default:
      return 0;
  }
}
