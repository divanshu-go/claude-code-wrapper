/**
 * Load Claude Code config from project .claude/settings.json
 * Merges with user-level config if present.
 */

import fs from "fs/promises";
import path from "path";
import os from "os";

const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");

async function readJsonSafe(filePath) {
  try {
    const data = await fs.readFile(filePath, "utf-8");
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export async function loadConfig(projectRoot = process.cwd()) {
  const projectSettings = path.join(projectRoot, ".claude", "settings.json");
  const userSettings = path.join(CONFIG_DIR, "settings.json");

  const project = await readJsonSafe(projectSettings);
  const user = await readJsonSafe(userSettings);

  return {
    ...user,
    ...project,
  };
}
