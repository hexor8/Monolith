const { contextBridge, ipcRenderer: ipc, webUtils } = require("electron");
const call = (ch) => (...a) => ipc.invoke(ch, ...a);
const send = (ch) => (...a) => ipc.send(ch, ...a);
const on = (ch) => (fn) => ipc.on(ch, (_e, ...a) => fn(...a));

contextBridge.exposeInMainWorld("hex", {
  onManager:on("manager:request"), managerReply:send("manager:reply"), detachManager:call("manager:detach"),
  tracker: call("tracker"), openCode: call("openCode"), sleepCheck:call("sleep:check"), sleepStop:call("sleep:stop"), init: call("init"), settings: call("settings"), saveState: call("state:save"),
  glassControl: send("glass:control"),
  transferOptions: call("pty:transferOptions"), transcript: call("pty:transcript"), start: call("pty:start"), write: send("pty:write"), resize: send("pty:resize"), kill: call("pty:kill"), killAll: call("pty:killAll"),
  onData: on("pty:data"), onExit: on("pty:exit"), onAgent: on("agent:event"), onCloseRequest: on("app:close-request"), onFocusSession: on("focus:session"), onOpenAgent: on("open:agent"), publishUsage: send("usage:publish"), liveSessions: send("sessions:live"), notchAlive: call("notch:alive"), quit: call("app:quit"),
  accounts: call("accounts"), addAccount: call("accounts:add"), auth: call("auth"), autostart: call("autostart"), usage: call("usage"), usageSplit: call("usage:split"),
  sessions: call("sessions"), context: call("context"), worktree: call("git:worktree"), changes: call("git:changes"), history: call("history"), sessionOpen: call("sessionOpen"),
  pickDir: call("pickDir"), pickBackground: call("pickBackground"), clipWrite: send("clip:write"), clipImage: call("clip:image"), saveImage: call("image:save"), imageUrl: call("image:thumb"),
  openDir: call("open:dir"), openUrl: send("open:url"), wispr: call("wispr"), resources: call("resources"),
  pathOf: (f) => webUtils.getPathForFile(f),
});
