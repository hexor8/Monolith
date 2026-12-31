// Reads Claude Code's local files. Nothing is written; a login token is only ever sent to api.anthropic.com.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const HOME = os.homedir();

function slice(file, bytes, fromEnd) {
  const size = fs.statSync(file).size;
  const buf = Buffer.alloc(Math.min(bytes, size));
  const fd = fs.openSync(file, "r");
  try { fs.readSync(fd, buf, 0, buf.length, fromEnd ? size - buf.length : 0); } finally { fs.closeSync(fd); }
  return buf.toString("utf8");
}

const parse = (text) => text.split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });

function sessionFiles(dir) {
  const root = path.join(dir, "projects");
  const out = [];
  let folders = [];
  try { folders = fs.readdirSync(root); } catch { return out; }
  for (const folder of folders) {
    if (folder.includes("claude-mem-observer")) continue;
    let names = [];
    try { names = fs.readdirSync(path.join(root, folder)); } catch { continue; }
    for (const n of names) {
      if (!n.endsWith(".jsonl")) continue;
      const file = path.join(root, folder, n);
      try { out.push({ file, id: n.slice(0, -6), mtime: fs.statSync(file).mtimeMs }); } catch {}
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

function describe(head, tail) {
  const first = parse(head);
  const cwd = first.find((e) => e.cwd)?.cwd;
  const named = parse(tail).reverse().find((e) => e.customTitle || e.aiTitle || (e.type === "summary" && e.summary));
  let title = named && (named.customTitle || named.aiTitle || named.summary);
  if (!title) {
    for (const e of first) {
      if (e.type !== "user" || e.isMeta) continue;
      const c = e.message?.content;
      const text = typeof c === "string" ? c : c?.find((p) => p.type === "text")?.text;
      if (text && !text.trimStart().startsWith("<")) { title = text; break; }
    }
  }
  return { cwd, title: title?.replace(/\s+/g, " ").trim().slice(0, 120) };
}

function sessions(dir, limit = 40) {
  const out = [];
  for (const s of sessionFiles(dir)) {
    if (out.length >= limit) break;
    try {
      const d = describe(slice(s.file, 262144), slice(s.file, 65536, true));
      if (d.cwd && d.title) out.push({ id: s.id, mtime: s.mtime, ...d });
    } catch {}
  }
  return out;
}

// Context size = everything the last main-thread reply was billed for.
function context(text) {
  const e = parse(text).reverse().find((x) => x.type === "assistant" && !x.isSidechain && x.message?.usage
    && x.message.model !== "<synthetic>");
  if (!e) return null;
  const u = e.message.usage;
  const tokens = ["input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"]
    .reduce((n, k) => n + (u[k] || 0), 0);
  return { tokens, model: e.message.model };
}

// All tokens a conversation used so far. Reads only what was added since the last look.
const totals = new Map(); // file -> { offset, sum, replies, busy }
function used(file) {
  let t = totals.get(file);
  if (!t) totals.set(file, t = { busy: Promise.resolve() });
  return t.busy = t.busy.then(() => count(file, t)).catch(() => null);
}
async function count(file, t) {
  const f = await fs.promises.open(file, "r");
  try {
    const { size } = await f.stat();
    if (!t.sum || size < t.offset) Object.assign(t, { offset: 0, sum: { input: 0, cached: 0, output: 0 }, replies: new Map() });
    const buf = Buffer.alloc(Math.min(size - t.offset, 4 * 1024 * 1024));
    while (t.offset < size) {
      const { bytesRead } = await f.read(buf, 0, buf.length, t.offset);
      const end = buf.subarray(0, bytesRead).lastIndexOf(10) + 1;
      if (!end && bytesRead < 4 * 1024 * 1024) break; // half a line: next time
      t.offset += end || bytesRead; // a line over 4 MB is skipped
      for (const e of parse(buf.toString("utf8", 0, end))) {
        const u = e?.type === "assistant" && e.message?.usage;
        if (!u) continue;
        const now = { input: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), cached: u.cache_read_input_tokens || 0, output: u.output_tokens || 0 };
        // One reply is written as several lines that repeat its usage: count only the newest.
        const id = e.message.id || e.uuid, before = t.replies.get(id);
        for (const k in now) t.sum[k] += now[k] - (before?.[k] || 0);
        t.replies.set(id, now);
      }
    }
    return { ...t.sum };
  } finally { await f.close(); }
}

async function sessionContext(dir, id) {
  const root = path.join(dir, "projects");
  try {
    for (const folder of fs.readdirSync(root)) {
      const file = path.join(root, folder, `${id}.jsonl`);
      if (!fs.existsSync(file)) continue;
      const c = context(slice(file, 524288, true));
      return c && { ...c, used: await used(file) };
    }
  } catch {}
  return null;
}

// Plan usage from the endpoint Claude Code's own /usage screen reads (undocumented, may change), sent with the
// account's local login to api.anthropic.com only. The token stays in this process and is never logged.
const cache = new Map(); // the endpoint answers 429 if polled often
function sharedUsage(name, file = path.join(path.dirname(SPLIT),"accounts_cache.json")) {
  if (!name) return null;
  try {
    const row = JSON.parse(fs.readFileSync(file,"utf8"))[name === "main" ? "acc2" : name];
    const at = Math.round(row.at * 1000), now = Date.now();
    if (!Number.isFinite(at) || at > now || now-at >= 180000) return null;
    const pick = ({utilization, resets_at}) => Number.isFinite(utilization) && utilization >= 0 &&
      utilization <= 100 && Date.parse(resets_at)>now ? {utilization,resets_at} : null;
    const five = pick(row.data.five_hour), week = pick(row.data.seven_day);
    return five && week ? {five,week,at,shared:true} : null;
  } catch { return null; } // missing or being replaced
}
const inflight=new Map();
async function usage(dir, force, name, localOnly = false) {
  const shared = sharedUsage(name);
  if (shared || localOnly) return shared;
  if (!inflight.has(dir)) inflight.set(dir,requestUsage(dir).finally(()=>inflight.delete(dir)));
  const result=await inflight.get(dir);
  // A new local sample can appear while a slow provider request is in flight.
  return sharedUsage(name) || result;
}
async function requestUsage(dir) {
  const hit = cache.get(dir);
  if (hit && (Date.now() < hit.value.retryAt || Date.now() - hit.at < 180000)) return hit.value;
  let value;
  try {
    const token = JSON.parse(fs.readFileSync(path.join(dir, ".credentials.json"), "utf8")).claudeAiOauth?.accessToken;
    if (!token) throw new Error("not signed in");
    const res = await fetch("https://api.anthropic.com/api/oauth/usage", {
      headers: { Authorization: `Bearer ${token}`, "anthropic-beta": "oauth-2025-04-20", "User-Agent": "monolith/1.0" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(res.status === 401 ? "login expired, open Claude once" : `HTTP ${res.status}`);
    const d = await res.json();
    value = { five: d.five_hour, week: d.seven_day, at: Date.now() };
  } catch (e) {
    value = { error: e.code === "ENOENT" && process.platform === "darwin" ? "Usage isn't available on a Mac" : e.code === "ENOENT" || e.message === "not signed in" ? "Not signed in" : e instanceof SyntaxError ? "Invalid usage data" : e.message, expired: /expired/.test(e.message), five: hit?.value.five, week: hit?.value.week, at: hit?.value.at };
  }
  // No request was made when signed out. A new login should be visible
  // immediately, without relaxing network cooldowns or retry deadlines.
  if (value.error === "Not signed in") { cache.delete(dir); return value; }
  const failures = value.error === "HTTP 429" ? (hit?.failures || 0) + 1 : 0;
  if (failures) value.retryAt = Date.now() + Math.min(30, 5 * 2 ** (failures - 1)) * 60000;
  cache.set(dir, { at: Date.now(), value, failures });
  return value;
}

// How much of each account's use came from this PC. The maths lives in PHASE's Claude page (one copy for both apps);
// without that page, or if it fails, nothing extra is shown.
const SPLIT = path.join(process.env.LOCALAPPDATA || path.join(HOME, ".local", "share"), "PHASE", "personal", "claude", "usage_split.py");
function usageSplit(limits) {
  return new Promise((resolve) => {
    if (!fs.existsSync(SPLIT)) return resolve({});
    const child = execFile("python", ["-I", SPLIT], { windowsHide: true, timeout: 20000 }, (err, out) => {
      try { resolve(err ? {} : JSON.parse(out)); } catch { resolve({}); }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(limits));
  });
}

// Where the user's shell keeps its history, and how to get the command out of a line.
function shellHistory(shell = path.basename(process.env.SHELL || "bash")) {
  if (process.platform === "win32") return [path.join(process.env.APPDATA || "", "Microsoft", "Windows", "PowerShell", "PSReadLine", "ConsoleHost_history.txt"), (l) => l];
  if (shell === "fish") return [path.join(process.env.XDG_DATA_HOME || path.join(HOME, ".local", "share"), "fish", "fish_history"), (l) => l.match(/^- cmd: (.*)/)?.[1] || ""];
  if (shell === "zsh") return [path.join(HOME, ".zsh_history"), (l) => l.replace(/^: \d+:\d+;/, "")];
  return [path.join(HOME, ".bash_history"), (l) => (/^#\d+$/.test(l) ? "" : l)];
}

// Prompts typed into Claude (its own history.jsonl) and the shell's own history, newest first.
function history(dir) {
  const read = (file, bytes) => { try { return slice(file, bytes, true); } catch { return ""; } };
  const seen = new Set();
  const claude = parse(read(path.join(dir, "history.jsonl"), 524288)).reverse().flatMap((e) => {
    const text = String(e.display || "").trim();
    if (!text || text.startsWith("/") || seen.has(text) || /^(\[(Pasted text|Image)[^\]]*\]\s*)+$/.test(text)) return [];
    seen.add(text);
    return [{ text: text.slice(0, 2000), project: e.project || "", at: e.timestamp || 0 }];
  }).slice(0, 300);
  const [file, command] = shellHistory();
  const shell = [...new Set(read(file, 131072).split(/\r?\n/).map((l) => command(l).trim()).filter(Boolean).reverse())].slice(0, 200);
  return { claude, shell };
}

module.exports = { sharedUsage, sessions, sessionContext, usage, usageSplit, history, shellHistory, describe, context, used };
