/**
 * Auth layer - uses `claude auth status` to check authentication.
 * This is the canonical way; the CLI stores credentials in platform-specific
 * locations (keychain on macOS, ~/.claude elsewhere) and we rely on it.
 */

import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
const CLAUDE_PATH = process.env.CLAUDE_PATH || "claude";

/**
 * Get auth status by running `claude auth status` (returns JSON).
 * Returns object with status: "authenticated" | "unauthenticated".
 */
export async function getAuthStatus() {
  // Check env first (Console API key) - fast path
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      status: "authenticated",
      method: "api_key",
      hasApiKey: true,
    };
  }

  try {
    const { stdout } = await execFileAsync(CLAUDE_PATH, ["auth", "status"], {
      encoding: "utf-8",
      timeout: 5000,
    });
    const data = JSON.parse(stdout.trim());
    if (data?.loggedIn === true) {
      return {
        status: "authenticated",
        method: data.authMethod || "oauth",
        hasOAuthToken: true,
      };
    }
  } catch (err) {
    // ENOENT = claude not found; non-zero exit = not logged in
  }

  return {
    status: "unauthenticated",
    method: null,
    hasApiKey: false,
    hasOAuthToken: false,
  };
}
