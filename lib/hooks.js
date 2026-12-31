// Receives Claude Code hook events over HTTP on 127.0.0.1, so agent states come from Claude itself.
const http = require("http");
const crypto = require("crypto");

const EVENTS = ["UserPromptSubmit", "PreToolUse", "PostToolUse", "Notification", "PermissionRequest", "Stop", "StopFailure", "SessionEnd"];

// Also answers GET /f/<token>?s=<session id> (HexNotch: show the tab running that conversation)
// and GET /n/<token>?a=<account> (HexNotch: open a new Claude agent on that account).
function start(onEvent, onFocus = () => false, onNew = () => false) {
  const token = crypto.randomBytes(16).toString("hex");
  const server = http.createServer((req, res) => {
    const f = req.method === "GET" && req.url.match(/^\/f\/([0-9a-f]{32})\?s=([0-9a-f-]{36})$/);
    if (f) { res.writeHead(f[1] === token && onFocus(f[2]) ? 200 : 404).end(); return; }
    const n = req.method === "GET" && req.url.match(/^\/n\/([0-9a-f]{32})\?a=([A-Za-z0-9_-]{1,40})$/);
    if (n) { res.writeHead(n[1] === token && onNew(n[2]) ? 200 : 404).end(); return; }
    const m = req.url.match(/^\/h\/([0-9a-f]{32})\/([0-9a-f-]{36})$/);
    if (req.method !== "POST" || !m || m[1] !== token) { res.writeHead(404).end(); return; }
    let body = "";
    req.on("data", (c) => { if (body.length < 2e6) body += c; });
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" }).end("{}"); // empty = no decision, Claude carries on
      try { onEvent(m[2], JSON.parse(body)); } catch (e) { console.error("[hooks] bad payload:", e.message); }
    });
  });
  const ready = new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
  const settingsFor = async (paneId) => {
    const url = `http://127.0.0.1:${await ready}/h/${token}/${paneId}`;
    const hook = [{ hooks: [{ type: "http", url, timeout: 3 }] }];
    return Object.fromEntries(EVENTS.map((e) => [e, hook]));
  };
  return { settingsFor, ready, token, close: () => server.close() };
}

// Trim a payload to what the UI needs; tool inputs can be huge.
function summarize(e) {
  const input = e.tool_input || {};
  const arg = input.command || input.file_path || input.path || input.pattern || input.url || input.description || input.prompt || "";
  return {
    prompt: e.hook_event_name === "UserPromptSubmit" ? String(e.prompt || "").slice(0, 64000) : "",
    reply: e.hook_event_name === "Stop" ? String(e.last_assistant_message || "") : "",
    background: !!input.run_in_background || /^(Agent|Task|CronCreate|Monitor|ScheduleWakeup|Workflow)$/i.test(e.tool_name||""),
    event: e.hook_event_name, session: e.session_id, cwd: e.cwd, tool: e.tool_name || "",
    arg: String(arg).replace(/\s+/g, " ").slice(0, 120), type: e.notification_type || "",
    message: String(e.message || e.error || "").slice(0, 200),
  };
}

module.exports = { start, summarize, EVENTS };
