# Claude Code Wrapper

Independent Node.js app that wraps the Claude Code CLI with a web UI. Reverse-engineered from the Claude Code VS Code extension.

## Prerequisites

1. **Claude Code CLI** installed and authenticated:
   ```bash
   claude auth login
   ```
   Or set `ANTHROPIC_API_KEY` for Console API billing.

2. **Node.js** 18+

## Quick Start

```bash
cd app
npm install
npm start
```

Open http://localhost:3742 in your browser.

## Architecture

```
Browser (Chat UI) <--WebSocket--> Server (Express) <--stdio JSON--> Claude CLI
```

- **Auth**: Reads credentials from `~/.claude/.credentials.json` (Linux/Windows) or macOS Keychain. Same store as `claude auth login`.
- **CLI wrapper**: Spawns `claude` and communicates via newline-delimited JSON over stdin/stdout.
- **Protocol**: See [analysis/PROTOCOL.md](../analysis/PROTOCOL.md) for message shapes.

## Protocol Notes

The extension spawns the CLI without `-p` (print mode). The exact CLI invocation for IDE/stdio JSON mode may vary by Claude Code version. If you see connection issues:

1. Ensure `claude` is in PATH: `which claude`
2. Check Claude Code version supports stdio JSON (see [code.claude.com/docs/en/headless](https://code.claude.com/docs/en/headless))
3. Try setting `CLAUDE_PATH` env var to your Claude binary

## Tool Approvals

When Claude requests tool access (Read, Edit, Bash), the UI shows Allow/Deny. The server forwards your choice to the CLI via `control_response`.

## Configuration

- `PORT`: Server port (default 3742)
- `CLAUDE_CONFIG_DIR`: Override config directory (default `~/.claude`)
- `ANTHROPIC_API_KEY`: Use Console API key instead of OAuth
