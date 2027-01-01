import { prisma } from "./db";
import { decrypt } from "./crypto";
import { publishAdminAlert } from "./events";
import { notifyAccountHealthIssue } from "./email";

export interface HealthResult {
  accountId: string;
  platform: string;
  healthy: boolean;
  error?: string;
  checkedAt: Date;
}

async function checkSingleAccount(accountId: string): Promise<HealthResult> {
  const account = await prisma.connectedAccount.findUnique({
    where: { id: accountId },
    include: { user: true },
  });

  if (!account) {
    return { accountId, platform: "unknown", healthy: false, error: "Account not found", checkedAt: new Date() };
  }

  try {
    const username = decrypt(account.encryptedUsername, account.userId);
    const password = decrypt(account.encryptedPassword, account.userId);

    const bridgeUrl = process.env.SENAI_BRIDGE_URL ?? "http://localhost:3001";
    const response = await fetch(`${bridgeUrl}/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tool: "sign_in",
        args: { platform: account.platform, username, password },
      }),
    });

    if (!response.ok) {
      throw new Error(`Bridge returned ${response.status}`);
    }

    const result = await response.json();
    const healthy = result.ok !== false;

    await prisma.connectedAccount.update({
      where: { id: accountId },
      data: { lastUsedAt: new Date() },
    });

    if (!healthy) {
      await prisma.activityLog.create({
        data: {
          userId: account.userId,
          action: "account:health:failed",
          details: { accountId, platform: account.platform, error: result.error ?? "Login failed" },
        },
      });
    }

    return {
      accountId,
      platform: account.platform,
      healthy,
      error: healthy ? undefined : (result.error ?? "Login failed"),
      checkedAt: new Date(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { accountId, platform: account.platform, healthy: false, error: message, checkedAt: new Date() };
  }
}

export async function checkAccountHealth(accountId: string): Promise<HealthResult> {
  return checkSingleAccount(accountId);
}

export async function checkAllAccountsHealth(): Promise<HealthResult[]> {
  const accounts = await prisma.connectedAccount.findMany({
    select: { id: true, platform: true, userId: true },
  });

  const results: HealthResult[] = [];
  let unhealthyCount = 0;

  for (const account of accounts) {
    const result = await checkSingleAccount(account.id);
    results.push(result);
    if (!result.healthy) {
      unhealthyCount++;
      notifyAccountHealthIssue(account.userId, account.platform, result.error ?? "login failed").catch(() => {});
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  if (unhealthyCount > 0) {
    publishAdminAlert({
      type: "health:accounts",
      message: `${unhealthyCount}/${accounts.length} accounts failed health check`,
      severity: unhealthyCount > accounts.length * 0.2 ? "critical" : "warn",
      data: { unhealthy: unhealthyCount, total: accounts.length },
    });
  }

  return results;
}
