const { app, BrowserWindow, ipcMain, dialog, clipboard, ClipboardItem, nativeImage, Menu, Notification, shell } = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const data = require("./claude-data");
const accounts = require("./lib/accounts");
const ptys = require("./lib/ptys");
const hooks = require("./lib/hooks");
const winhelper = require("./lib/winhelper");
const resources = require("./lib/resources");
const wispr = require("./lib/wispr");
const git = require("./lib/git");
const { jsonFile } = require("./lib/store");

const TerminalColors = require("./ui/lib/terminal-colors");
const DEFAULTS = {
  claudeTerminal: "native", ...TerminalColors.defaults,
  theme: "peach", fontSize: 14, fontFamily: "Cascadia Mono", cwd: os.homedir(), account: "main", model: "", effort: "",
  codexFullAccess: false, bypass: false, matchColors: true, userColor: "#d9f99d", copyOnSelect: true, autoResume: false, sidebar: true,
  notifyDone: true, notifyApproval: true, notifyError: true, recentDirs: [],
  accentColor: "", fgColor: "#eeeeee", bgColor: "#0a0a0a", panelColor: "#141414",
  claudeStyle: false, colorOutput: true, defaultView: "terminal", chatSize: 15, lineHeight: 1.15, expandTools: false, chatMono: false,
  codexColor: "#7dd3fc", successColor: "#7fd88f", errorColor: "#f08087", warningColor: "#e5c07b",
  quietHeaders: true, animations: true, uiScale: 100,
  askNames: true, studio: true, classic: false, sideWidth: 258, sideLeft: true, sideSplit: 0.6,
  video: "", videoOn: false, videoDim: 80, videoBlur: 6, notch: true,
  backgroundType: "video", backgroundImage: "", terminalTransparency: 100,
  surfaceTransparency: 76, desktopGlass: false,
  dictation:"auto", sleepMinutes:"off", usageChoice:"follow", provider: "claude", codexAccount: "main", setupDone: false,
};
const COLOR = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
const backgroundFormats = {
  image: ["png","jpg","jpeg","webp","avif","bmp"],
  video: ["mp4","webm","mov","m4v"]
};

app.setName("MONOLITH");
// Test copies run with their own data folder so they never touch the real tabs and settings.
if (process.env.MONOLITH_DATA) app.setPath("userData", process.env.MONOLITH_DATA);
const userData = app.getPath("userData");
fs.mkdirSync(userData, { recursive: true });
// One MONOLITH per data folder: a second launch (taskbar, notch, shortcut) just brings the open window forward.
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); });
// Settings saved before the setup screen existed belong to someone who is already set up.
DEFAULTS.setupDone = fs.existsSync(path.join(userData, "settings.json"));

const settingsFile = jsonFile(path.join(userData, "settings.json"), DEFAULTS);
TerminalColors.validate(settingsFile.read());
const stateFile = jsonFile(path.join(userData, "state.json"), {});
const saveSettings = (patch) => {
  const s = { ...settingsFile.read() };
  for (const k of Object.keys(DEFAULTS)) if (patch && k in patch && typeof patch[k] === typeof DEFAULTS[k]) s[k] = patch[k];
  TerminalColors.validate(s);
  s.defaultView = s.defaultView === "chat" ? "chat" : "terminal";
  s.chatSize = clamp(s.chatSize, 11, 28, 15);
  s.lineHeight = clamp(s.lineHeight, 1, 1.6, 1.15);
  s.fontSize = clamp(s.fontSize, 9, 28, 14);
  if (![80,90,100,110,120,125].includes(s.uiScale)) s.uiScale = 100;
  s.sideWidth = clamp(s.sideWidth, 220, 640, 300);
  s.sideSplit = clamp(s.sideSplit, 0.2, 0.85, 0.6);
  s.videoDim = clamp(s.videoDim, -50, 100, 80);
  s.videoBlur = clamp(s.videoBlur, 0, 30, 6);
  s.terminalTransparency = clamp(s.terminalTransparency, 0, 100, 100);
  s.surfaceTransparency = clamp(s.surfaceTransparency, 0, 100, 76);
  for (const k of ["fgColor", "bgColor", "panelColor", "userColor", "codexColor", "successColor", "errorColor", "warningColor"]) if (!COLOR.test(s[k])) s[k] = DEFAULTS[k];
  if (s.accentColor && !COLOR.test(s.accentColor)) s.accentColor = "";
  // Keep videoOn as the master switch so existing video setups carry over.
  if (!["image", "landscape", "video"].includes(s.backgroundType)) s.backgroundType = "video";
  const file = s.backgroundType === "image" ? s.backgroundImage : s.video;
  if (s.videoOn && s.backgroundType !== "landscape" && !(path.isAbsolute(file) && backgroundFormats[s.backgroundType].includes(path.extname(file).slice(1).toLowerCase()) && fs.existsSync(file))) s.videoOn = false;
  settingsFile.write(s);
  return s;
};

let win, quitting = false;
const send = (ch, ...a) => { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); };
const manager = require("./lib/manager").bridge(send), team = require("./lib/team");
ipcMain.on("manager:reply",(_e,ticket,result)=>{manager.reply(ticket,result);team.reply(ticket,result);});
ipcMain.handle("manager:detach",()=>manager.close());
let liveSessions = new Set(); // conversations open in a pane right now (the renderer keeps this current)
const hookServer = hooks.start((pane, payload) => ptys.agentEvent(pane, hooks.summarize(payload), send), (session) => {
  if (!win || !liveSessions.has(session)) return false;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  send("focus:session", session);
  return true;
}, (account) => {
  if (!win || (account !== "default" && !accounts.list().some((a) => a.name === account))) return false; // "default" = the account new agents use
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  send("open:agent", account);
  return true;
});
// Usage per account for HexNotch's Claude tab (no emails or tokens: names, percentages, reset times).
const usageFile = path.join(userData, "usage.json");
// Where HexNotch finds the focus endpoint. Removed again on quit.
const controlFile = path.join(userData, "control.json");
hookServer.ready.then((port) => fs.writeFileSync(controlFile, JSON.stringify({ port, token: hookServer.token, pid: process.pid })));
const NOTCH_ALIVE = path.join(process.env.LOCALAPPDATA || os.tmpdir(), "PHASE", "notch", "claude_alive");

const account = (name) => accounts.find(name);
const provider = (p) => (p === "codex" ? "codex" : "claude");
// ~/.claude-deepseek is its own choice next to Claude and Codex, not a Claude account to pick.
const DEEPSEEK = "deepseek";
const names = (p) => accounts.list(provider(p)).map((a) => a.name).filter((n) => p === "codex" || n !== DEEPSEEK);
// Start with Windows is only offered by the installed app: a source checkout has no stable program to register.
const canAutostart = app.isPackaged && process.platform === "win32";

// Window transparency is a creation option. A settings edit must never recreate
// a window with running terminals. Apply the native frame choice on next launch.
const desktopGlass = process.platform === "win32" && settingsFile.read().desktopGlass === true;
function createWindow() {
  const { screen } = require("electron");
  const area = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: Math.min(1320, area.width), height: Math.min(820, area.height), minWidth: 760, minHeight: 480, title: "MONOLITH",
    // The Linux package keeps this picture next to the app, for the menu entry.
    icon: app.isPackaged && process.platform === "linux" ? path.join(process.resourcesPath, "icon.png") : path.join(__dirname, "ui", "icon.png"),
    ...(desktopGlass ? {
      frame: false, transparent: true, resizable: false, backgroundColor: "#00000000"
    } : {
      backgroundColor: "#0a0a0a", titleBarStyle: "hidden",
      titleBarOverlay: { color: "#00000000", symbolColor: "#ababab", height: 38 },
      trafficLightPosition: { x: 14, y: 14 } // Mac only
    }),
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  if (desktopGlass) {
    let restoreBounds;
    ipcMain.on("glass:control", (event, action) => {
      if (!win || event.sender !== win.webContents) return;
      if (action === "minimize") win.minimize();
      if (action === "close") win.close(); // regular confirmation and save
      if (action === "fit") {
        const current = win.getBounds();
        win.setBounds(restoreBounds || screen.getDisplayMatching(current).workArea);
        restoreBounds = restoreBounds ? null : current;
      }
    });
  }
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  // The renderer asks in its own dialog; it calls app:quit when the user agrees.
  win.on("close", (e) => {
    if (quitting) return;
    e.preventDefault();
    send("app:close-request", ptys.pids().length);
  });
  win.on("closed", () => { win = null; });
  win.loadFile(path.join(__dirname, "ui", "index.html"));
  // Run from the folder (bare electron.exe): tell the taskbar how to restart MONOLITH, so a pin doesn't open empty Electron.
  if (process.platform === "win32" && !app.isPackaged)
    win.setAppDetails({ appId: "dev.hexor8.monolith", relaunchDisplayName: "MONOLITH",
      relaunchCommand: `"${process.execPath}" "${app.getAppPath()}"`, appIconPath: path.join(__dirname, "ui", "icon.ico") });
}

// Looks once per start whether HEXOR_8 released a newer MONOLITH. Nothing is downloaded here.
let notice; // kept, so the click still works later
const newVersion = () => fetch("https://api.github.com/repos/hexor8/Monolith/releases/latest", { signal: AbortSignal.timeout(8000) })
  .then((r) => r.json()).then(({ tag_name }) => {
    const v = /^v(\d+\.\d+\.\d+)$/.exec(tag_name)?.[1];
    if (v && v.localeCompare(app.getVersion(), "en", { numeric: true }) > 0)
      (notice = new Notification({ title: `MONOLITH ${v} is out`, body: "Click to open the download page." }))
        .on("click", () => shell.openExternal("https://github.com/hexor8/Monolith/releases/latest")).show();
  }).catch(() => {}); // offline: try again next start

app.whenReady().then(() => {
  app.setAppUserModelId("dev.hexor8.monolith");
  // A Mac needs its menu for Cmd+C, Cmd+V and Cmd+Q. Quit asks first, like closing the window.
  Menu.setApplicationMenu(process.platform !== "darwin" ? null : Menu.buildFromTemplate([
    { label: "MONOLITH", submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" },
      { label: "Quit MONOLITH", accelerator: "Cmd+Q", click: () => win?.close() }] },
    { role: "editMenu" }, { role: "windowMenu" }]));
  createWindow();
  if (app.isPackaged) newVersion();

  ipcMain.handle("init", () => ({
    desktopGlass,
    openCode:!!ptys.openCodeExe(), settings: settingsFile.read(), state: stateFile.read(), accounts: names(), codexAccounts: names("codex"), deepseek: accounts.list().some((a) => a.name === DEEPSEEK),
    home: os.homedir(), version: app.getVersion(), build: Number(os.release().split(".")[2]) || 0,
    platform: process.platform, shell: process.platform === "win32" ? "PowerShell" : path.basename(process.env.SHELL || "bash"), wispr: process.platform==="win32" ? !!wispr.shortcut() : process.platform==="darwin" &&
      ["/Applications",path.join(os.homedir(),"Applications")].some(dir=>fs.existsSync(path.join(dir,"Wispr Flow.app"))), canAutostart, hexnotch: fs.existsSync(path.dirname(NOTCH_ALIVE)),
  }));
  let captionHeight;
  ipcMain.handle("settings", (_e, patch) => {
    const saved = saveSettings(patch);
    const factor = saved.uiScale / 100;
    if (Math.abs(win.webContents.getZoomFactor() - factor) > .001) win.webContents.setZoomFactor(factor);
    // Windows measures native caption buttons in DIP, the renderer in zoomed CSS pixels.
    const height = Math.round((saved.studio && !saved.classic ? 44 : 38) * factor);
    if (!desktopGlass && process.platform !== "darwin" && height !== captionHeight) {
      win.setTitleBarOverlay({height});
      captionHeight = height;
    }
    return saved;
  });
  ipcMain.handle("state:save", (_e, s) => {
    if (!s || typeof s !== "object" || JSON.stringify(s).length > 5e6) return false;
    stateFile.write(s);
    return true;
  });

  ipcMain.handle("pty:transferOptions", (_e,id,names)=>ptys.transferOptions(id,names));
  ipcMain.handle("pty:transcript", (_e, pane, id, cursor) => ptys.transcript(pane, id, cursor));
  ipcMain.handle("pty:start", (_e, id, spec) => ptys.start(id, spec || {}, {
    userData, settings: settingsFile.read(), hookSettings: hookServer.settingsFor, send, manager,
  }));
  ipcMain.on("pty:write", (_e, id, d) => ptys.write(id, d));
  ipcMain.on("pty:resize", (_e, id, c, r) => ptys.resize(id, c, r));
  ipcMain.handle("sleep:check", async (_e,id,pid,session)=>{
    if(!ptys.sleepReady(id,pid,session))return false;
    const list=await winhelper.send("procs");
    return list.ok && !ptys.runsCommand(id,list.procs) && ptys.sleepReady(id,pid,session);
  });
  ipcMain.handle("sleep:stop", (_e,id,pid,session)=>{
    if(!ptys.sleepReady(id,pid,session))return false;
    return ptys.kill(id).then(()=>true);
  });
  ipcMain.handle("pty:kill", (_e, id) => ptys.kill(id));
  ipcMain.handle("pty:killAll", () => ptys.killAll());
  ipcMain.handle("app:quit", async () => {
    quitting = true;
    await ptys.killAll();
    winhelper.stop();
    win?.close();
  });

  ipcMain.handle("accounts", (_e, p) => names(p));
  ipcMain.handle("accounts:add", (_e, name, share, p) => {
    try { return accounts.add(name, !!share, provider(p)); } catch (e) { return { error: e.message }; }
  });
  ipcMain.handle("openCode", (_e,what,cwd) => ["models","sessions"].includes(what)
    ? require("./lib/opencode").read(ptys.openCodeExe(),what,cwd).catch(()=>[]) : []);
  ipcMain.handle("auth", (_e, name, force, p) => accounts.status(accounts.find(name, provider(p)).name, provider(p) === "codex" ? ptys.codexExe() : ptys.claudeExe(), force, provider(p)));
  ipcMain.handle("autostart", (_e, on) => {
    if (!canAutostart) return false;
    if (typeof on === "boolean") app.setLoginItemSettings({ openAtLogin: on });
    return app.getLoginItemSettings().openAtLogin;
  });
  const tracker=require("./lib/usage");
  ipcMain.handle("usage", async (_e, name, force, localOnly) => {
    const raw=await data.usage(account(name).dir, force, name, localOnly);
    return raw && {...raw,reading:tracker.normalize("claude",raw)};
  });
  ipcMain.handle("tracker", (_e,kind,name)=>{
    if(kind==="opencode")return tracker.read(kind,ptys.openCodeExe(),os.homedir());
    const match=kind==="codex" && accounts.list("codex").find(a=>a.name===name);
    return match ? tracker.read(kind,ptys.codexExe(),match.dir) : {limits:[],error:"Account unavailable"};
  });
  ipcMain.handle("usage:split", (_e, limits) => data.usageSplit(limits));
  ipcMain.handle("sessions", (_e, name) => data.sessions(account(name).dir, 60));
  ipcMain.handle("context", (_e, name, id) => data.sessionContext(account(name).dir, id));
  ipcMain.handle("git:worktree", (_e, cwd, title) => git.worktree(cwd, title));
  ipcMain.handle("git:changes", (_e, cwd) => git.changes(cwd));
  ipcMain.handle("history", (_e, name) => data.history(account(name).dir));
  ipcMain.handle("sessionOpen", (_e, name, id) => ptys.transcriptExists(account(name), id));

  ipcMain.handle("pickDir", async () => (await dialog.showOpenDialog(win, { properties: ["openDirectory"] })).filePaths[0]);
  ipcMain.handle("pickBackground", async (_e, kind) => {
    if (kind !== "image" && kind !== "video") return;
    const filters = [{ name: kind === "image" ? "Image" : "Video", extensions: backgroundFormats[kind] }];
    return (await dialog.showOpenDialog(win, { properties:["openFile"], filters })).filePaths[0];
  });
  ipcMain.on("clip:write", (_e, t) => clipboard.writeText(String(t)));
  // Put an image on the clipboard so Claude's own "paste image" key attaches it. Returns the text it replaced.
  ipcMain.handle("clip:image", async (_e, file) => {
    if (!IMAGE.test(file) || !fs.existsSync(file)) return { error: "not an image" };
    const img = nativeImage.createFromPath(file);
    if (img.isEmpty()) return { error: "could not read image" };
    const prev = await clipboard.readText();
    await clipboard.write([new ClipboardItem({ "image/png": new Blob([img.toPNG()], { type: "image/png" }) })]);
    return { ok: true, prev };
  });
  // A pasted screenshot becomes a PNG in the temp folder so it can be attached like a dropped file.
  const pasteDir = path.join(os.tmpdir(), "monolith-paste");
  ipcMain.handle("image:save", (_e, bytes) => {
    const img = nativeImage.createFromBuffer(Buffer.from(bytes));
    if (img.isEmpty()) return { error: "That clipboard item is not an image MONOLITH can read." };
    fs.mkdirSync(pasteDir, { recursive: true });
    const file = path.join(pasteDir, `paste-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`);
    fs.writeFileSync(file, img.toPNG());
    return { path: file };
  });
  ipcMain.handle("image:thumb", (_e, file) => {
    if (!IMAGE.test(file) || !fs.existsSync(file)) return "";
    const img = nativeImage.createFromPath(file);
    return img.isEmpty() ? "" : img.resize({ height: 112 }).toDataURL();
  });
  ipcMain.handle("open:dir", (_e, p) => (fs.existsSync(p) && fs.statSync(p).isDirectory() ? shell.openPath(p) : "not a folder"));
  ipcMain.on("open:url", (_e, u) => { if (/^https?:\/\//.test(u)) shell.openExternal(u); });

  ipcMain.handle("wispr", async (_e,system) => {
    if(process.platform!=="win32" || !win?.isFocused())return {error:"Focus MONOLITH first."};
    if(system===true)return winhelper.send("keys 91,72");
    const vks = wispr.shortcut();
    if (!vks) return { error: "Wispr Flow's hands-free shortcut was not found." };
    win.focus();
    return winhelper.send(`keys ${vks.join(",")}`);
  });
  ipcMain.on("usage:publish", (_e, list) => {
    if (!Array.isArray(list)) return;
    const num = (v) => (Number.isFinite(v) ? v : null), str = (v) => (typeof v === "string" ? v.slice(0, 40) : null);
    const clean = list.slice(0, 20).map((a) => ({ name: String(a.name).slice(0, 40), five: num(a.five), fiveResets: str(a.fiveResets),
      week: num(a.week), weekResets: str(a.weekResets), loggedIn: a.loggedIn !== false, error: str(a.error) }));
    fs.writeFile(usageFile, JSON.stringify({ at: Date.now(), accounts: clean }), () => {});
  });
  ipcMain.on("sessions:live", (_e, list) => { liveSessions = new Set(Array.isArray(list) ? list.map(String) : []); });
  // HexNotch is running and showing Claude alerts itself (it refreshes this file every few seconds).
  ipcMain.handle("notch:alive", () => { try { return Date.now() - fs.statSync(NOTCH_ALIVE).mtimeMs < 30000; } catch { return false; } });
  ipcMain.handle("resources", (_e, summary) => summary === true ? resources.summary() : resources.sample(app, ptys.pids()));
});

app.on("window-all-closed", () => {
  manager.close();
  team.closeAll();
  hookServer.close();
  try { if (JSON.parse(fs.readFileSync(controlFile, "utf8")).pid === process.pid) fs.unlinkSync(controlFile); } catch {}
  // Pasted screenshots older than a day are no longer needed.
  try { for (const f of fs.readdirSync(path.join(os.tmpdir(), "monolith-paste"))) { const p = path.join(os.tmpdir(), "monolith-paste", f); if (Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.unlinkSync(p); } } catch {}
  app.quit();
});
app.on("before-quit", () => { quitting = true; });
