const API_KEYS = (process.env.SENAI_API_KEYS ?? "").split(",").map((k) => k.trim()).filter(Boolean);
let keyIndex = 0;

function getNextKey(): string {
  if (API_KEYS.length === 0) throw new Error("No platform API keys configured");
  const key = API_KEYS[keyIndex % API_KEYS.length];
  keyIndex++;
  return key;
}

async function senaiCall(tool: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const key = getNextKey();
  const base = process.env.SENAI_API_URL ?? "https://api.senai.uk";

  const res = await fetch(`${base}/v1/tools/${tool}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify(args),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Platform API ${tool} failed (${res.status}): ${text}`);
  }

  return res.json();
}

export async function listAccounts() {
  return senaiCall("list_accounts");
}

export async function signIn(accountId: string, subject?: string) {
  const args: Record<string, unknown> = { account_id: accountId };
  if (subject) args.subject = subject;
  return senaiCall("sign_in", args);
}

export async function getSignIn(signInId: string) {
  return senaiCall("get_sign_in", { id: signInId });
}

export async function startTasks(signInId: string, tasks: string[], discord = false) {
  return senaiCall("start_tasks", { sign_in_id: signInId, tasks, discord });
}

export async function getJob(jobId: string) {
  return senaiCall("get_job", { id: jobId });
}

export async function listJobs() {
  return senaiCall("list_jobs");
}

export async function getSlots() {
  return senaiCall("get_slots");
}

export async function getSettings(opts?: { platform?: string; accountId?: string; scheduleId?: string }) {
  const args: Record<string, unknown> = {};
  if (opts?.platform) args.platform = opts.platform;
  if (opts?.accountId) args.account_id = opts.accountId;
  if (opts?.scheduleId) args.schedule_id = opts.scheduleId;
  return senaiCall("get_settings", args);
}

export async function updateSettings(
  settings: Record<string, unknown>,
  opts?: { platform?: string; accountId?: string; scheduleId?: string }
) {
  const args: Record<string, unknown> = { settings };
  if (opts?.platform) args.platform = opts.platform;
  if (opts?.accountId) args.account_id = opts.accountId;
  if (opts?.scheduleId) args.schedule_id = opts.scheduleId;
  return senaiCall("update_settings", args);
}

export async function listSchedules() {
  return senaiCall("list_schedules");
}

export async function listGroups() {
  return senaiCall("list_groups");
}

export async function getPlatformStatus(platform: string) {
  return senaiCall("get_platform_status", { platform });
}

export async function getHistory(accountId: string) {
  return senaiCall("get_history", { account_id: accountId });
}

export function getKeyCount(): number {
  return API_KEYS.length;
}

export const DAILY_API_CAP = 50;

export const PLATFORMS = [
  "maths", "reader", "science", "learning", "bedrock", "mathswatch",
  "tassomai", "century", "educake", "carousel", "languagenut", "drfrost",
  "sentencebuilders", "activehub", "kayscience", "uplearn", "smartrevise",
] as const;

export type Platform = typeof PLATFORMS[number];
