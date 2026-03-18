/**
 * CLI wrapper - uses `claude -p` (print) mode for programmatic responses.
 * This is the documented, supported way; the stdio protocol requires IDE-specific args.
 */

import { spawn } from "child_process";

const CLAUDE_PATH = process.env.CLAUDE_PATH || "claude";

export class ClaudeCliWrapper {
  constructor(options = {}) {
    this.claudePath = options.claudePath || CLAUDE_PATH;
    this.cwd = options.cwd || process.cwd();
    this.onMessage = options.onMessage || (() => {});
    this.onError = options.onError || (() => {});
    this.lastSessionId = null;
    this.isReady = false;
  }

  async start() {
    // No persistent process - we use -p mode per message
    this.isReady = true;
    this.lastSessionId = null;
  }

  sendUserMessage(content) {
    if (!this.isReady) return;

    const prompt = typeof content === "string" ? content : String(content);
    const args = ["-p", prompt, "--output-format", "json"];

    // Continue previous conversation if we have one
    if (this.lastSessionId) {
      args.push("--resume", this.lastSessionId);
    }

    const child = spawn(this.claudePath, args, {
      cwd: this.cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("close", (code) => {
      if (code !== 0 && code !== null) {
        this.onError(new Error(stderr.trim() || `Claude exited with code ${code}`));
        return;
      }
      try {
        const data = JSON.parse(stdout.trim());
        if (data?.session_id) {
          this.lastSessionId = data.session_id;
        }
        const text = data?.result ?? data?.structured_output ?? stdout;
        if (text) {
          this.onMessage({
            type: "assistant",
            message: {
              content: typeof text === "string" ? [{ type: "text", text }] : text,
            },
          });
        }
      } catch (e) {
        // Fallback: treat stdout as plain text
        if (stdout.trim()) {
          this.onMessage({
            type: "assistant",
            message: { content: [{ type: "text", text: stdout.trim() }] },
          });
        }
      }
    });

    child.on("error", (err) => {
      this.onError(err);
    });
  }

  kill() {
    this.isReady = false;
    this.lastSessionId = null;
  }
}
