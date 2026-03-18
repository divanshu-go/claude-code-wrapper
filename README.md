# Claude Code Wrapper

Independent Node.js app that wraps the Claude Code CLI with a web UI. Reverse-engineered from the Claude Code VS Code extension.

## Prerequisites

1. **Claude Code CLI** installed and on your PATH
2. **Node.js** 18+

No manual auth needed—the web UI shows a login screen and handles authentication when you click "Claude.ai Subscription."

## Quick Start

```bash
cd app
npm install
npm start
```

Open http://localhost:3742 in your browser.

## How It Works

1. **Login screen**: If not authenticated, the app shows a login screen. Click "Claude.ai Subscription" to open your browser and sign in (Claude Pro, Team, or Enterprise).
2. **Chat screen**: After login, you get a chat UI. Type messages and click Send. Tool requests (Read, Edit, Bash) show Allow/Deny prompts.
3. **Log out**: Use the "Log out" button in the header to sign out and return to the login screen.

## Architecture

```
Browser (Chat UI) <--WebSocket--> Server (Express) <--spawns--> Claude CLI (-p mode)
```

- **Auth**: The web UI triggers `claude auth login` when you click the login button. Credentials are stored by the CLI (Keychain on macOS, `~/.claude` elsewhere).
- **CLI**: The server spawns `claude -p "<message>" --output-format json` per user message. Responses are parsed as JSON. Sessions are resumed via `--resume <session_id>`.
- **Protocol**: This app uses Claude CLI print mode (`-p`), not the extension's stdio JSON protocol. See [analysis/PROTOCOL.md](../analysis/PROTOCOL.md) for the VS Code extension protocol reference.

## Tool Approvals

When Claude requests tool access (Read, Edit, Bash), the UI shows Allow/Deny. The server forwards your choice to the CLI.

## Configuration

- `PORT`: Server port (default 3742)
- `CLAUDE_PATH`: Path to Claude CLI binary (default `claude`)
- `CLAUDE_CONFIG_DIR`: Override config directory (default `~/.claude`)
