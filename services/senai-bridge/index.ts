import express from "express";

const API_KEYS = (process.env.SENAI_API_KEYS ?? "").split(",").map((k) => k.trim()).filter(Boolean);
let keyIndex = 0;

function getNextKey(): string {
  if (API_KEYS.length === 0) throw new Error("No platform API keys configured");
  const key = API_KEYS[keyIndex % API_KEYS.length];
  keyIndex++;
  return key;
}

const BASE_URL = process.env.SENAI_API_URL ?? "https://api.senai.uk";

async function apiCall(tool: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const key = getNextKey();
  const res = await fetch(`${BASE_URL}/v1/tools/${tool}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${tool} failed (${res.status}): ${text}`);
  }
  return res.json();
}

let dailyJobCount = 0;
let lastResetDate = new Date().toDateString();
const DAILY_CAP = 50;

function checkAndResetDaily(): void {
  const today = new Date().toDateString();
  if (today !== lastResetDate) {
    dailyJobCount = 0;
    lastResetDate = today;
  }
}

const app = express();
app.use(express.json());

app.post("/execute", async (req, res) => {
  try {
    const { tool, args } = req.body;
    if (!tool || typeof tool !== "string") {
      res.status(400).json({ error: "tool name required" });
      return;
    }

    const jobTools = ["start_tasks", "sign_in"];
    if (jobTools.includes(tool)) {
      checkAndResetDaily();
      if (dailyJobCount >= DAILY_CAP) {
        res.status(429).json({ error: "Daily API cap reached (50/day)", remaining: 0 });
        return;
      }
    }

    const result = await apiCall(tool, args ?? {});

    if (jobTools.includes(tool)) dailyJobCount++;

    res.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: message });
  }
});

app.get("/capacity", (_req, res) => {
  checkAndResetDaily();
  res.json({
    ok: true,
    dailyUsed: dailyJobCount,
    dailyCap: DAILY_CAP,
    remaining: DAILY_CAP - dailyJobCount,
    keys: API_KEYS.length,
  });
});

app.post("/accounts/list", async (_req, res) => {
  try {
    const result = await apiCall("list_accounts");
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.post("/accounts/sign-in", async (req, res) => {
  try {
    checkAndResetDaily();
    if (dailyJobCount >= DAILY_CAP) {
      res.status(429).json({ error: "Daily cap reached" });
      return;
    }
    const { accountId, subject } = req.body;
    const args: Record<string, unknown> = { account_id: accountId };
    if (subject) args.subject = subject;
    const result = await apiCall("sign_in", args);
    dailyJobCount++;
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.post("/tasks/start", async (req, res) => {
  try {
    checkAndResetDaily();
    if (dailyJobCount >= DAILY_CAP) {
      res.status(429).json({ error: "Daily cap reached" });
      return;
    }
    const { signInId, tasks, discord } = req.body;
    const result = await apiCall("start_tasks", { sign_in_id: signInId, tasks, discord: discord ?? false });
    dailyJobCount++;
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/jobs/:id", async (req, res) => {
  try {
    const result = await apiCall("get_job", { id: req.params.id });
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/jobs", async (_req, res) => {
  try {
    const result = await apiCall("list_jobs");
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/slots", async (_req, res) => {
  try {
    const result = await apiCall("get_slots");
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.post("/settings/get", async (req, res) => {
  try {
    const result = await apiCall("get_settings", req.body);
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.post("/settings/update", async (req, res) => {
  try {
    const result = await apiCall("update_settings", req.body);
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/schedules", async (_req, res) => {
  try {
    const result = await apiCall("list_schedules");
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/platform/:platform/status", async (req, res) => {
  try {
    const result = await apiCall("get_platform_status", { platform: req.params.platform });
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

app.get("/health", (_req, res) => {
  checkAndResetDaily();
  res.json({ ok: true, keys: API_KEYS.length, dailyUsed: dailyJobCount, dailyCap: DAILY_CAP });
});

const PORT = parseInt(process.env.BRIDGE_PORT ?? "3001", 10);
app.listen(PORT, "127.0.0.1", () => {
  console.log(`Platform bridge (API mode) listening on 127.0.0.1:${PORT}`);
});
