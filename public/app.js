/**
 * Frontend - WebSocket client for Claude Code Wrapper
 * Login screen for Claude.ai Subscription (Pro, Team, Enterprise) only
 */

const loginScreen = document.getElementById("login-screen");
const chatScreen = document.getElementById("chat-screen");
const loginBtn = document.getElementById("login-btn");
const loginStatus = document.getElementById("login-status");
const chat = document.getElementById("chat");
const input = document.getElementById("input");
const sendBtn = document.getElementById("send");
const authStatus = document.getElementById("auth-status");
const logoutBtn = document.getElementById("logout-btn");
const toolRequest = document.getElementById("tool-request");
const toolNameEl = document.getElementById("tool-name");
const toolDescEl = document.getElementById("tool-desc");
const toolAllowBtn = document.getElementById("tool-allow");
const toolDenyBtn = document.getElementById("tool-deny");

let ws = null;
let pendingToolResponse = null;
let sessionStarted = false;
let pendingMessage = null;
let authPollTimer = null;

function showScreen(which) {
  if (which === "login") {
    loginScreen.classList.remove("hidden");
    chatScreen.classList.add("hidden");
  } else {
    loginScreen.classList.add("hidden");
    chatScreen.classList.remove("hidden");
    connect();
  }
}

function setLoginStatus(text, type = "") {
  loginStatus.textContent = text;
  loginStatus.classList.remove("hidden", "loading", "error");
  if (type) loginStatus.classList.add(type);
}

async function checkAuth() {
  const res = await fetch("/api/auth");
  const auth = await res.json();
  return auth.status === "authenticated";
}

function pollForAuth() {
  if (authPollTimer) return;
  setLoginStatus("Complete login in the browser, then we'll continue...", "loading");

  authPollTimer = setInterval(async () => {
    const ok = await checkAuth();
    if (ok) {
      clearInterval(authPollTimer);
      authPollTimer = null;
      setLoginStatus("", "hidden");
      showScreen("chat");
    }
  }, 2000);
}

loginBtn.addEventListener("click", async () => {
  loginBtn.disabled = true;
  setLoginStatus("Opening browser for login...", "loading");

  try {
    const res = await fetch("/api/auth/login", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login failed");
    pollForAuth();
  } catch (err) {
    setLoginStatus(err.message || "Failed to start login", "error");
    loginBtn.disabled = false;
  }
});

logoutBtn.addEventListener("click", async () => {
  logoutBtn.disabled = true;
  try {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Logout failed");
    if (ws) {
      ws.close();
      ws = null;
    }
    showScreen("login");
  } catch (err) {
    addMessage(`Logout failed: ${err.message}`, "system");
  } finally {
    logoutBtn.disabled = false;
  }
});

function addMessage(text, type = "assistant") {
  const div = document.createElement("div");
  div.className = `message ${type}`;
  const content = document.createElement("div");
  content.textContent = text;
  div.appendChild(content);
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function addMarkdownMessage(content) {
  const div = document.createElement("div");
  div.className = "message assistant";
  div.innerHTML = renderSimpleMarkdown(content);
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function renderSimpleMarkdown(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function connect() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${window.location.host}`);

  ws.onopen = () => {
    addMessage("Connected. Click Send to start a session.", "system");
    sendBtn.disabled = false;
  };

  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      handleMessage(msg);
    } catch (e) {
      addMessage(`Error: ${ev.data}`, "system");
    }
  };

  ws.onclose = () => {
    sessionStarted = false;
    addMessage("Disconnected. Reconnecting...", "system");
    sendBtn.disabled = true;
    setTimeout(connect, 2000);
  };

  ws.onerror = () => {};
}

function handleMessage(msg) {
  switch (msg.type) {
    case "cli_message":
      handleCliMessage(msg.message);
      break;
    case "cli_error":
      addMessage(`Error: ${msg.error}`, "system");
      break;
    case "started":
      sessionStarted = true;
      addMessage("Session started. You can now send messages.", "system");
      if (pendingMessage) {
        ws.send(JSON.stringify({ type: "send", content: pendingMessage }));
        pendingMessage = null;
      }
      break;
    case "tool_request":
      showToolRequest(msg);
      break;
    case "error":
      addMessage(`Error: ${msg.error}`, "system");
      break;
    default:
      break;
  }
}

function handleCliMessage(m) {
  if (m.type === "user") {
    const content = m.message?.content;
    if (Array.isArray(content)) {
      const text = content.find((c) => c.type === "text")?.text || "";
      if (text) addMessage(text, "user");
    } else if (typeof content === "string") {
      addMessage(content, "user");
    }
  } else if (m.type === "assistant") {
    const content = m.message?.content;
    if (Array.isArray(content)) {
      const text = content.find((c) => c.type === "text")?.text || "";
      if (text) addMarkdownMessage(text);
    } else if (typeof content === "string") {
      addMarkdownMessage(content);
    }
  } else if (m.type === "progress") {
    // Could show spinner or status
  }
}

function showToolRequest(msg) {
  pendingToolResponse = msg;
  toolNameEl.textContent = msg.toolName || "unknown";
  toolDescEl.textContent = msg.input ? JSON.stringify(msg.input).slice(0, 200) : "";
  toolRequest.classList.remove("hidden");
}

function sendToolResponse(allowed) {
  if (ws && ws.readyState === 1 && pendingToolResponse) {
    ws.send(
      JSON.stringify({
        type: "tool_response",
        toolUseID: pendingToolResponse.toolUseID,
        allowed,
      })
    );
  }
  pendingToolResponse = null;
  toolRequest.classList.add("hidden");
}

toolAllowBtn.addEventListener("click", () => sendToolResponse(true));
toolDenyBtn.addEventListener("click", () => sendToolResponse(false));

sendBtn.addEventListener("click", () => {
  const text = input.value.trim();
  if (!text || !ws || ws.readyState !== 1) return;
  addMessage(text, "user");
  input.value = "";
  if (!sessionStarted) {
    pendingMessage = text;
    ws.send(JSON.stringify({ type: "start" }));
  } else {
    ws.send(JSON.stringify({ type: "send", content: text }));
  }
});

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendBtn.click();
  }
});

// Initial auth check - show login or chat
fetch("/api/auth")
  .then((r) => r.json())
  .then((auth) => {
    if (auth.status === "authenticated") {
      showScreen("chat");
    } else {
      showScreen("login");
    }
  })
  .catch(() => {
    showScreen("login");
  });
