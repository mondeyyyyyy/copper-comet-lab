import express from "express";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const app = express();
app.use(express.json());

let mcpClient: Client | null = null;

async function ensureClient(): Promise<Client> {
  if (mcpClient) return mcpClient;

  const transport = new StdioClientTransport({
    command: process.env.SENAI_COMMAND ?? "npx",
    args: (process.env.SENAI_ARGS ?? "senai-mcp").split(" "),
    env: { ...process.env },
  });

  const client = new Client({ name: "contrail-bridge", version: "1.0.0" }, { capabilities: {} });
  await client.connect(transport);
  mcpClient = client;
  return client;
}

app.post("/execute", async (req, res) => {
  try {
    const { tool, args } = req.body;
    if (!tool || typeof tool !== "string") {
      res.status(400).json({ error: "tool name required" });
      return;
    }

    const client = await ensureClient();
    const result = await client.callTool({ name: tool, arguments: args ?? {} });
    res.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: message });
  }
});

app.get("/tools", async (_req, res) => {
  try {
    const client = await ensureClient();
    const tools = await client.listTools();
    res.json({ ok: true, tools: tools.tools });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: message });
  }
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, connected: mcpClient !== null });
});

app.post("/reconnect", async (_req, res) => {
  try {
    if (mcpClient) {
      await mcpClient.close();
      mcpClient = null;
    }
    await ensureClient();
    res.json({ ok: true, message: "Reconnected" });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, error: message });
  }
});

const PORT = parseInt(process.env.BRIDGE_PORT ?? "3001", 10);
app.listen(PORT, "127.0.0.1", () => {
  console.log(`Platform bridge listening on 127.0.0.1:${PORT}`);
  ensureClient().then(() => console.log("MCP client connected")).catch(console.error);
});
