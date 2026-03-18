/**
 * Web server - Express + WebSocket for streaming Claude Code output to browser.
 */

import express from "express";
import { WebSocketServer } from "ws";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { ClaudeCliWrapper } from "./cli-wrapper.js";
import { getAuthStatus } from "./auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3742;

const app = express();
const server = createServer(app);

// Static files (frontend)
app.use(express.static(path.join(__dirname, "..", "public")));

// API: auth status
app.get("/api/auth", async (_req, res) => {
  try {
    const status = await getAuthStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: logout (runs claude auth logout - clears OAuth credentials)
app.post("/api/auth/logout", async (_req, res) => {
  try {
    const { spawn } = await import("child_process");
    const claudePath = process.env.CLAUDE_PATH || "claude";

    await new Promise((resolve, reject) => {
      const child = spawn(claudePath, ["auth", "logout"], {
        stdio: "ignore",
      });
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`logout exited ${code}`))));
      child.on("error", reject);
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: trigger Claude.ai Subscription login (spawns claude auth login, opens browser)
app.post("/api/auth/login", async (_req, res) => {
  try {
    const { spawn } = await import("child_process");
    const claudePath = process.env.CLAUDE_PATH || "claude";

    // Spawn claude auth login - it will open the user's browser for OAuth
    const child = spawn(claudePath, ["auth", "login"], {
      stdio: "ignore",
      detached: true,
      env: {
        ...process.env,
        // Prefer Claude.ai subscription flow
        CLAUDE_CODE_FORCE_LOGIN_METHOD: "claudeai",
      },
    });
    child.unref();

    res.json({ ok: true, message: "Browser should open for login" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API: health
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

// WebSocket: one CLI session per connection
const wss = new WebSocketServer({ server });

wss.on("connection", (ws, req) => {
  const cwd = process.cwd();
  let cli = null;

  const sendToClient = (msg) => {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(msg));
    }
  };

  cli = new ClaudeCliWrapper({
    cwd,
    onMessage: (msg) => sendToClient({ type: "cli_message", message: msg }),
    onError: (err) => sendToClient({ type: "cli_error", error: err.message }),
    canUseTool: async (toolName, input, opts) => {
      sendToClient({
        type: "tool_request",
        toolName,
        input,
        toolUseID: opts?.toolUseID,
      });
      return new Promise((resolve) => {
        const handler = (data) => {
          try {
            const parsed = JSON.parse(data.toString());
            if (parsed.type === "tool_response" && parsed.toolUseID === opts?.toolUseID) {
              ws.removeListener("message", handler);
              resolve({ allowed: parsed.allowed });
            }
          } catch (_) {}
        };
        ws.on("message", handler);
        setTimeout(() => {
          ws.removeListener("message", handler);
          resolve({ allowed: false });
        }, 30000);
      });
    },
  });

  ws.on("message", async (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === "start") {
        await cli.start();
        sendToClient({ type: "started" });
      } else if (msg.type === "send" && cli) {
        cli.sendUserMessage(msg.content);
      } else if (msg.type === "tool_response") {
        // Handled in canUseTool promise
      }
    } catch (err) {
      sendToClient({ type: "error", error: err.message });
    }
  });

  ws.on("close", () => {
    if (cli) cli.kill();
  });
});

server.listen(PORT, () => {
  console.log(`Claude Code Wrapper running at http://localhost:${PORT}`);
  console.log("Open in browser to log in via the web UI");
});
