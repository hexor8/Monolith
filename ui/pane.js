// One terminal pane: xterm + its process + its agent record. Panes outlive layout changes (the element just moves).
const ICON = {
  minimize: '<path d="M5 12h14"/>',
  fit: '<rect x="5" y="5" width="14" height="14" rx="1.5"/>',
  message: '<path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 3v-3a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2ZM7 9h10M7 13h6"/>',
  single: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
  claude: '<path d="M12 2v20M2 12h20M7 3.34l10 17.32M3.34 7l17.32 10M3.34 17 20.66 7M7 20.66 17 3.34" stroke-width="2.2"/>',
  opencode: '<path d="M4 4h16v16H4zM9 9h6v6H9z"/>',
  codex: '<path d="m12 2 9 5v10l-9 5-9-5V7zM7 9l3 3-3 3m5 0h5"/>',
  // DeepSeek's own whale, from figures/logo.svg in github.com/deepseek-ai/DeepSeek-V2
  deepseek: '<path transform="translate(0 3.1) scale(.43)" fill="currentColor" stroke="none" d="M55.6128 3.47119C55.0175 3.17944 54.7611 3.73535 54.413 4.01782C54.2939 4.10889 54.1932 4.22729 54.0924 4.33667C53.2223 5.26587 52.2057 5.87646 50.8776 5.80347C48.9359 5.69409 47.2781 6.30469 45.8126 7.78979C45.5012 5.9585 44.4663 4.86499 42.8909 4.16357C42.0667 3.79907 41.2332 3.43457 40.6561 2.64185C40.2532 2.07715 40.1432 1.44849 39.9418 0.828857C39.8135 0.455322 39.6853 0.0725098 39.2548 0.00878906C38.7877 -0.0639648 38.6045 0.327637 38.4213 0.655762C37.6886 1.99512 37.4047 3.47119 37.4321 4.96533C37.4962 8.32739 38.9159 11.0059 41.7369 12.9102C42.0575 13.1289 42.1399 13.3474 42.0392 13.6665C41.8468 14.3225 41.6178 14.9602 41.4164 15.6162C41.2881 16.0354 41.0957 16.1265 40.647 15.9441C39.0991 15.2974 37.7618 14.3406 36.5803 13.1836C34.5745 11.2429 32.761 9.10181 30.4988 7.42529C29.9675 7.03345 29.4363 6.66919 28.8867 6.32275C26.5786 4.08154 29.189 2.24097 29.7935 2.02246C30.4254 1.79468 30.0133 1.01099 27.9708 1.02026C25.9283 1.0293 24.0599 1.71265 21.6786 2.62378C21.3306 2.7605 20.9641 2.8606 20.5886 2.94263C18.4271 2.53271 16.1831 2.44141 13.8384 2.70581C9.42371 3.19775 5.89758 5.28418 3.30554 8.84668C0.191406 13.1289 -0.54126 17.9941 0.356323 23.0691C1.29968 28.4172 4.02905 32.8452 8.22388 36.3076C12.5745 39.8972 17.5845 41.6558 23.2997 41.3186C26.771 41.1182 30.6361 40.6536 34.9958 36.9636C36.0948 37.5103 37.2489 37.7288 39.1632 37.8928C40.6378 38.0295 42.0575 37.8201 43.1565 37.5923C44.8784 37.2278 44.7594 35.6333 44.1366 35.3418C39.09 32.9912 40.1981 33.9478 39.1907 33.1733C41.7552 30.1394 45.6204 26.9868 47.1316 16.7732C47.2506 15.9624 47.1499 15.4521 47.1316 14.7961C47.1224 14.3953 47.214 14.2405 47.672 14.1948C48.9359 14.0491 50.1632 13.7029 51.2898 13.0833C54.5596 11.2976 55.8784 8.36377 56.1898 4.84692C56.2357 4.30933 56.1807 3.75342 55.6128 3.47119ZM27.119 35.123C22.2281 31.2783 19.856 30.0117 18.8759 30.0664C17.96 30.1211 18.1249 31.1689 18.3263 31.8523C18.537 32.5264 18.8118 32.9912 19.1964 33.5833C19.462 33.9751 19.6453 34.5581 18.9309 34.9956C17.3555 35.9705 14.6169 34.6675 14.4886 34.6038C11.3014 32.7268 8.63611 30.2485 6.75842 26.8594C4.94495 23.5974 3.89172 20.0989 3.71765 16.3633C3.67188 15.4614 3.9375 15.1423 4.83508 14.9785C6.0166 14.7598 7.23474 14.7141 8.41626 14.8872C13.408 15.6162 17.6577 17.8484 21.2206 21.3835C23.2539 23.397 24.7926 25.8025 26.3772 28.1531C28.0624 30.6494 29.8759 33.0276 32.184 34.9773C32.9991 35.6606 33.6494 36.1799 34.2722 36.5627C32.3947 36.7722 29.2622 36.8179 27.119 35.123ZM29.4637 20.0442C29.4637 19.6433 29.7843 19.3245 30.1874 19.3245C30.2789 19.3245 30.3613 19.3425 30.4346 19.3699C30.5354 19.4065 30.627 19.4612 30.7002 19.543C30.8285 19.6707 30.9017 19.8528 30.9017 20.0442C30.9017 20.4451 30.5812 20.7639 30.1782 20.7639C29.7751 20.7639 29.4637 20.4451 29.4637 20.0442ZM36.7452 23.7798C36.2781 23.9712 35.811 24.135 35.3622 24.1533C34.6661 24.1897 33.9059 23.9072 33.4938 23.561C32.8527 23.0234 32.3947 22.7229 32.2023 21.7844C32.1199 21.3835 32.1656 20.7639 32.239 20.4087C32.4038 19.6433 32.2206 19.1514 31.6803 18.7048C31.2406 18.3403 30.6819 18.2402 30.0682 18.2402C29.8392 18.2402 29.6287 18.1399 29.4729 18.0579C29.2164 17.9304 29.0059 17.6116 29.2073 17.2197C29.2714 17.0923 29.5829 16.7825 29.6561 16.7278C30.4896 16.2539 31.4513 16.4089 32.3397 16.7642C33.1641 17.1013 33.7869 17.7209 34.6844 18.5955C35.6003 19.6523 35.7651 19.9441 36.2872 20.7366C36.6995 21.3562 37.075 21.9939 37.3314 22.7229C37.4871 23.1785 37.2856 23.552 36.7452 23.7798Z"/>',
  shell: '<path d="m4 6 6 6-6 6m9 0h7"/>',
  shield: '<path d="M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM12 8v4m0 3v.2"/>',
  clip: '<path d="M7 13l8-8a4 4 0 0 1 6 6L11 21a6 6 0 0 1-8-9L13 2M7 13a2 2 0 1 0 3 3l7-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sliders: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  more: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  splitR: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16"/>',
  splitD: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16"/>',
  max: '<path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4"/>',
  unmax: '<path d="M8 4v4H4M16 4v4h4M8 20v-4H4M16 20v-4h4"/>',
  restart: '<path d="M20 11a8 8 0 0 0-15.5-2M4 5v4h4M4 13a8 8 0 0 0 15.5 2M20 19v-4h-4"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
  cmd: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  side: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M15 4v16"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  agents: '<rect x="5" y="8" width="14" height="11" rx="2"/><path d="M12 4v4M9.5 13v1M14.5 13v1"/>',
  usage: '<path d="M4 18a8 8 0 1 1 16 0M12 18l4-5"/>',
  folder: '<path d="M4 6h5l2 2h9v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>',
  book: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  pulse: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  star: '<path d="m12 4 2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
};
const icon = (name, label) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>${label ? `<span class="sr">${label}</span>` : ""}`;
// DeepSeek runs inside Claude Code, on the account folder ~/.claude-deepseek.
const isDeepseek = (s) => s.kind === "claude" && s.account === "deepseek";
const providerMark = s => `<span class="studio-only providerMark">${icon(s.kind === "login" ? "user" : isDeepseek(s) ? "deepseek" : s.kind)}</span>`;

const STATES = {
  idle: ["Not started", "idle"], starting: ["Starting", "busy"], running: ["Running", "busy"], waiting: ["Waiting for input", "ok"],
  approval: ["Needs approval", "warn"], completed: ["Completed", "ok"], failed: ["Failed", "bad"], stopped: ["Stopped", "idle"],
};
const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
// shortcut: matches Claude Code's limit line by its wording; update if Claude changes it
const LIMIT = /(?:hit your (?:usage )?limit|(?:usage|5-hour|weekly|session) limit reached|limit reached)[^\n]{0,40}?resets?\b[^\n]{0,40}/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shortPath = (p, home) => (!p ? "" : p === home ? "~" : p.split(/[\\/]/).filter(Boolean).pop() || p);

class Pane {
  constructor(app, spec) {
    this.app = app;
    this.continueOnce = !!spec.continue;
    this.uid = spec.uid || crypto.randomUUID();
    this.bossLaunch=spec.bossLaunch;
    this.spec = { kind: spec.kind || "claude", cwd: spec.cwd, account: spec.account || "main", codexAccount: spec.codexAccount || app.S.codexAccount, model: spec.model || "",
      effort: spec.effort || "", sessionId: spec.sessionId || null, title: spec.title || "", renamed: !!spec.renamed };
    if(spec.backgroundRisk)this.spec.backgroundRisk=true;
    if(spec.asleep && spec.kind==="claude" && spec.sessionId)this.spec.asleep=true;
    if (spec.provider) this.spec.provider = spec.provider; // sign-in panes only
    if (!this.spec.title) this.spec.title = this.defaultTitle();
    Object.assign(this, { state: "idle", pid: null, startedAt: 0, lastActivity: 0, activity: "", exitCode: null, turn: 0, notified: new Set() });

    this.el = document.createElement("div");
    this.el.className = "pane";
    this.el.dataset.uid = this.uid;
    this.el.dataset.kind = this.spec.kind;
    if (isDeepseek(this.spec)) this.el.dataset.provider = "deepseek";
    this.spec.view = spec.view || app.S.defaultView;
    if (typeof spec.composer === "boolean") this.spec.composer = spec.composer;
    this.el.innerHTML = `
      <div class="phead">
        ${providerMark(this.spec)}
        <span class="dot"></span><span class="ptitle" title="Double-click to rename"></span><button type="button" class="pacct" data-a="acct" title="Account for this pane: click to switch" aria-haspopup="menu"></button><span class="pmeta"></span>
        <span class="grow"></span>
        <div class="studio-only reader" role="group" aria-label="Conversation view">
          <button data-a="chat">Chat</button><button data-a="terminal">Terminal</button>
        </div>
        <button type="button" class="switch-view" data-a="view" hidden></button>
        <button type="button" class="studio-only composerToggle" data-a="composer">${icon("message")}</button>
        <button class="icon sm" data-a="splitR" title="Split right (Alt+Shift+=)">${icon("splitR", "Split right")}</button>
        <button class="icon sm" data-a="splitD" title="Split down (Alt+Shift+-)">${icon("splitD", "Split down")}</button>
        <button class="icon sm" data-a="quad" title="Four equal panes (2 × 2)">${icon("grid", "Four equal panes")}</button>
        <button class="icon sm" data-a="max" title="Maximize (Ctrl+Shift+M)">${icon("max", "Maximize")}</button>
        <button class="icon sm studio-only" data-a="actions" title="Pane actions" aria-haspopup="menu">${icon("more","Pane actions")}</button>
        <button class="icon sm" data-a="close" title="Close pane (Ctrl+Shift+W)">${icon("x", "Close pane")}</button>
      </div>
      <div class="viewport"><div class="pbody"></div><section class="chatlog" hidden aria-label="Conversation" tabindex="0"></section></div>
      <div class="plimit" hidden role="alert"></div>
      <div class="pcomp" hidden>
        <div class="thumbs"></div>
        <div class="box">
          <input type="file" multiple hidden>
          <button type="button" class="studio-only attach" title="Attach files">${icon("clip","Attach files")}</button>
          <textarea rows="1" placeholder="Message Claude…" aria-label="Message Claude"></textarea>
          <button type="button" class="studio-only dictate" title="Dictate with Wispr">${icon("mic","Dictate")}</button>
          <button type="button" class="send" title="Send (Enter)">${icon("send", "Send")}</button>
        </div>
        <div class="studio-only paneInfo">${providerMark(this.spec)}<button class="providerInfo" type="button"></button><i></i>${icon("folder")}<span></span></div>
        <div class="chint"><span><b>Enter</b> send</span><span><b>Shift+Enter</b> new line</span><span><b>Ctrl+V</b> paste text or a screenshot</span><span><b>↑</b> last message</span><span><b>Esc</b> type in the terminal</span></div>
      </div>
      <form class="pfind" hidden><input placeholder="Find" aria-label="Find in terminal"><button type="button" data-f="prev" class="ghost">↑</button><button type="button" data-f="next" class="ghost">↓</button><button type="button" data-f="close" class="ghost">esc</button></form>
      <div class="pover" hidden></div>`;
    this.body = this.el.querySelector(".pbody");
    this.over = this.el.querySelector(".pover");
    this.el.querySelector(".phead").addEventListener("click", (e) => {
      const a = e.target.closest("button")?.dataset.a;
      if (!a) return;
      e.stopPropagation();
      if (a === "composer") this.toggleComposer();
      else if (a === "chat" || a === "terminal") this.chat?.show(a === "chat");
      else if (a === "acct") app.paneAccountMenu(this, e.target.closest("button"));
      else app.paneAction(this, a, e.target.closest("button"));
    });
    this.el.querySelector(".ptitle").addEventListener("dblclick", () => app.renamePane(this));
    this.el.addEventListener("pointerdown", (e) => app.focusPane(this, false, !!e.target.closest(".pcomp, .plimit, .chatlog, .livebar, .phead button")), true);
    this.wireDrop();
    this.wireFind();
    this.wireComposer();
    Keys.controls(this.el,app.info.platform);
    // Interactive Codex does not hand this PTY its thread ID. Never infer
    // ownership from cwd, timestamps or another process's session files.
    if (this.spec.kind === "claude") {
      this.chat = new ChatView(this);
      this.chat.toggle.hidden = false;
    }
    this.updateComposer();
    this.paint();
  }

  focusInput() {
    if (this.chat?.visible && !this.chat.expanded && !this.comp.el.hidden) this.comp.ta.focus({ preventScroll: true });
    else this.term?.focus();
  }

  updateComposer() {
    const coding = ["claude","codex","opencode"].includes(this.spec.kind);
    const open = coding && (!this.app.studio || (this.spec.composer ?? (this.spec.kind === "claude" && this.spec.view === "chat")));
    const button = this.el.querySelector(".composerToggle");
    button.hidden = !coding;
    button.title = (open ? "Hide" : "Show") + " message box";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(open));
    // Keep the textarea, attachments and input history attached to this pane.
    this.comp.el.hidden = !open;
  }

  toggleComposer() {
    this.spec.composer = this.comp.el.hidden;
    this.updateComposer();
    if (this.chat?.visible) this.chat.live(this.chat.expanded);
    if (this.comp.el.hidden) this.focusInput();
    else this.comp.ta.focus({preventScroll:true});
    this.app.changed();
  }

  defaultTitle() {
    if (this.spec.kind === "shell") return this.app.info.shell;
    if (this.spec.kind === "login") return `Sign in: ${this.spec.account}`;
    return shortPath(this.spec.cwd, this.app.info.home) || "Claude";
  }

  get displayTitle() {
    if(this.app.manager.id && ["claude","codex","opencode"].includes(this.spec.kind)) return this.app.manager.number(this)+" · "+this.spec.title;
    if (!this.position || this.app.S.classic) return this.spec.title;
    return this.position + " · " + this.spec.title;
  }
  get statusLabel() {
    if(this.spec.asleep)return "Asleep";
    if(this.spec.kind==="opencode" && this.state==="running"){
      if(this.activity==="Error")return "Error";
      if(this.activity==="Working")return "Working";
      return this.finished?"Finished (estimated)":"Connected";
    }
    if (this.state === "waiting" && this.finished) return "Finished";
    return this.spec.kind === "codex" && this.state === "running" ? "Connected" : STATES[this.state][0];
  }
  get alive() { return ["starting", "running", "waiting", "approval"].includes(this.state); }

  // ------------------------------------------------------------ terminal
  mount() {
    if (this.term) { this.fitSoon(); return; }
    const S = this.app.S;
    const term = (this.term = new Terminal({
      fontFamily: `"${S.fontFamily}", Consolas, monospace`, fontSize: S.fontSize, theme: this.app.palette(this.spec.kind), lineHeight: S.lineHeight, cursorBlink: true,
      scrollback: 10000, allowTransparency: true, allowProposedApi: true, ...(this.app.info.platform === "win32" ? { windowsPty: { backend: "conpty", buildNumber: this.app.info.build } } : {}),
    }));
    this.fit = new FitAddon.FitAddon();
    this.search = new SearchAddon.SearchAddon();
    term.loadAddon(this.fit);
    term.loadAddon(this.search);
    // Claude copies its own mouse selection with an OSC 52 escape; this writes it to the clipboard. Reads are refused.
    term.loadAddon(new ClipboardAddon.ClipboardAddon(undefined, { readText: () => "", writeText: (_s, text) => { hex.clipWrite(text); this.app.toast("Copied"); } }));
    term.loadAddon(new WebLinksAddon.WebLinksAddon((_e, url) => hex.openUrl(url)));
    term.open(this.body);
    this.syncRenderer();
    if (this.chat || this.spec.kind === "codex") {
      this.marks = new Map();
      term.onWriteParsed(() => this.scheduleColors());
      term.onResize(() => this.scheduleColors());
      term.onScroll(() => this.scheduleColors());
    }
    this.el.addEventListener("compositionstart",()=>{this.composing=true;this.inputRevision++;});
    this.el.addEventListener("compositionend",()=>{this.composing=false;});
    term.onWriteParsed(()=>this.app.manager.parsed(this));
    term.onData((d) => {
      if(this.alive && !/^\x1b(?:\[[IO]$|\[\??[\d;]+[Rc]|\]|\[<[0-9;]+[Mm])/.test(d)){
        this.lastTyped=Date.now();this.inputRevision++;
        if(d==="\r" || d==="\x03") this.terminalDraft=false;
        else if(d==="\x7f" || d==="\x15") this.terminalDraft="check";
        else if(!d.startsWith("\x1b") || d.includes("\x1b[200~") || d==="\x1b\r") this.terminalDraft=true;
      }
      if (this.alive) hex.write(this.uid, d); else if (d === "\r" && !this.alive) this.start(); });
    term.onResize(({ cols, rows }) => hex.resize(this.uid, cols, rows));
    term.attachCustomKeyEventHandler((e) => this.key(e));
    let copyTimer;
    term.onSelectionChange(() => {
      clearTimeout(copyTimer);
      if (S.copyOnSelect && term.hasSelection()) copyTimer = setTimeout(() => hex.clipWrite(term.getSelection()), 200);
    });
    // Image-only clipboard (a screenshot): hand it to Claude's own paste-image key. Text goes through xterm's paste.
    this.body.addEventListener("paste", (e) => {
      const dt = e.clipboardData;
      if (dt.getData("text/plain")) return;
      if ([...dt.items].some((i) => i.type.startsWith("image/")) && this.spec.kind === "claude") {
        e.preventDefault(); e.stopPropagation();
        hex.write(this.uid, this.app.info.platform === "win32" ? "\x1bv" : "\x16"); // Claude's paste-image key: Alt+V, or Ctrl+V outside Windows
      }
    }, true);
    this.body.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (term.hasSelection()) this.copy(); else navigator.clipboard.readText().then((t) => t && term.paste(t)).catch(() => {});
    });
    new ResizeObserver(() => this.fitSoon()).observe(this.body);
    this.fitSoon();
  }

  // Decorate the parsed viewport only. Never modify the PTY stream or copied text.
  scheduleColors() {
    if (!this.marks || this.colorTimer) return;
    this.colorTimer = setTimeout(() => {
      this.colorTimer = null;
      const t = this.term, b = t.buffer.active, S = this.app.outputStyle();
      const wanted = new Map();
      // Still dispose old decorations below when leaving the 1.1 style.
      if ((this.spec.kind !== "claude" || S.claudeTerminal === "legacy") && (S.colorOutput || S.matchColors)) {
        let color;
        for (let row = b.viewportY; row < b.viewportY + t.rows; row++) {
          const line = b.getLine(row);
          if (!line) continue;
          const text = line.translateToString(true).trim();
          if (!line.isWrapped) {
            const prompt = /^[>❯›]\s+\S/.test(text);
            color = prompt && (S.colorOutput || S.matchColors) ? S.userColor
              : !S.colorOutput ? null
              : /^(?:✓|✔|\+[^+]|passed\b|success\b)/i.test(text) ? S.successColor
              : /^(?:✗|✘|-[^-\s]|error\b|failed\b)/i.test(text) ? S.errorColor
              : /^(?:⚠|warning\b|warn:|do you want to\b)/i.test(text) ? S.warningColor : null;
          }
          // Color only cells with no native foreground. Never repaint ANSI code or tool spans.
          let start = 0, current = null;
          for (let x = 0; x <= t.cols; x++) {
            const cell = x < t.cols ? line.getCell(x) : null;
            const user = S.matchColors && cell?.isBgRGB() && cell.getBgColor() === 0x16200f;
            const role = user || color === S.userColor;
            const white = !S.claudeStyle && role && (cell?.isFgPalette() && [7,15].includes(cell.getFgColor()) ||
              cell?.isFgRGB() && [0xffffff,0xeeeeee].includes(cell.getFgColor()));
            const next = cell && (cell.isFgDefault() || white) && !cell.isInverse() ? (user ? S.userColor : color) : null;
            if (next !== current) {
              if (current) wanted.set(row + ":" + start, {row, x:start, width:x-start, color:current});
              current = next;
              start = x;
            }
          }
        }
      }
      for (const [key, mark] of this.marks) {
        const next = wanted.get(key);
        if (next && !mark.marker.isDisposed && mark.buffer === b.type && mark.marker.line === next.row && mark.color === next.color && mark.width === next.width) wanted.delete(key);
        else { mark.marker.dispose(); this.marks.delete(key); }
      }
      for (const [key, span] of wanted) {
        const marker = t.registerMarker(span.row - b.baseY - b.cursorY);
        if (!marker) continue;
        t.registerDecoration({ marker, x:span.x, width:span.width, foregroundColor:span.color });
        this.marks.set(key, { ...span, marker, buffer:b.type });
      }
    }, 110);
  }

  fitSoon() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => { if (this.term && this.body.clientWidth > 20 && this.body.clientHeight > 20) { try { this.fit.fit(); } catch {} } });
  }

  key(e) {
    if (e.type !== "keydown") return !(e.key === "Enter" && e.shiftKey);
    const k = e.key.toLowerCase(), primary=Keys.primary(e,this.app.info.platform);
    if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (this.alive) hex.write(this.uid, "\x1b\r"); return false; }
    if (primary && !e.altKey && k === "v") return false; // let the browser fire a real paste event (works for Wispr too)
    if (primary && !e.altKey && k === "c" && (e.shiftKey || this.term.hasSelection())) { e.preventDefault(); this.copy(); return false; }
    if (primary && e.shiftKey && k === "f") { e.preventDefault(); this.openFind(); return false; }
    return !this.app.shortcut(e); // app shortcuts run from the window listener
  }

  copy() {
    const t = this.term.getSelection();
    if (!t) return;
    hex.clipWrite(t); this.term.clearSelection(); this.app.toast("Copied");
  }

  screenText() {
    const b = this.term.buffer.active, out = [];
    for (let i = 0; i < b.length; i++) out.push(b.getLine(i)?.translateToString(true) ?? "");
    return out.join("\n").replace(/\n+$/, "");
  }

  // ------------------------------------------------------------ drop + find
  wireDrop() {
    const el = this.el;
    el.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); el.classList.add("drop"); } });
    el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove("drop"); });
    el.addEventListener("drop", async (e) => {
      e.preventDefault(); el.classList.remove("drop");
      const files = [...e.dataTransfer.files].map((f) => hex.pathOf(f)).filter(Boolean);
      if (files.length && e.target.closest(".pcomp")) return this.attachFiles(files);
      if (!files.length || !this.term) return;
      this.app.focusPane(this);
      const images = this.spec.kind === "claude" && this.alive ? files.filter((f) => IMAGE.test(f)) : [];
      const rest = files.filter((f) => !images.includes(f));
      const n = await this.sendImages(images, rest);
      if (n) this.app.toast(`Attached ${n} image${n > 1 ? "s" : ""}`);
      if (rest.length) this.term.paste(rest.map((p) => (/\s/.test(p) ? `"${p}"` : p)).join(" ") + " ");
      this.term.focus();
    });
  }

  // Claude attaches an image when it gets Alt+V with the image on the clipboard; one at a time, then the old clipboard text comes back.
  async sendImages(files, failed = []) {
    // Claude reads the clipboard a moment after the key, so wait until it shows the new [Image #N] before moving on.
    const count = () => (this.screenText().match(/\[Image #\d+\]/g) || []).length;
    let prev = null, n = 0;
    for (const f of files) {
      const r = await hex.clipImage(f);
      if (r.error) { failed.push(f); continue; }
      if (prev === null) prev = r.prev;
      const before = count();
      hex.write(this.uid, this.app.info.platform === "win32" ? "\x1bv" : "\x16"); // Claude's paste-image key: Alt+V, or Ctrl+V outside Windows
      let ok = false;
      for (let t = 0; t < 50 && !ok; t++) { await sleep(100); ok = count() > before; }
      if (ok) n++; else failed.push(f);
    }
    if (prev) hex.clipWrite(prev);
    return n;
  }

  // ------------------------------------------------------------ input box
  wireComposer() {
    const c = this.el.querySelector(".pcomp");
    this.comp = { el: c, ta: c.querySelector("textarea"), thumbs: c.querySelector(".thumbs"), send: c.querySelector(".send"), images: [], hist: [], hi: -1 };
    const { ta } = this.comp;
    const picker = c.querySelector("input[type=file]");
    c.querySelector(".attach").onclick = () => picker.click();
    picker.onchange = () => {
      this.attachFiles([...picker.files].map(f => hex.pathOf(f)).filter(Boolean));
      picker.value = "";
    };
    const mic = c.querySelector(".dictate");
    this.app.voiceButton(mic);
    mic.onclick = () => { this.app.focusPane(this); this.app.wispr(); };
    const provider = c.querySelector(".providerInfo");
    if (["claude","codex"].includes(this.spec.kind)) {
      provider.title = "Switch account";
      provider.setAttribute("aria-haspopup","menu");
      provider.onclick = () => this.app.paneAccountMenu(this, provider);
    } else provider.disabled = true;
    if (["codex","opencode"].includes(this.spec.kind)) {
      const label=this.spec.kind==="opencode"?"Message OpenCode":"Message Codex";
      ta.placeholder = label+"…";
      ta.setAttribute("aria-label", label);
      c.querySelector(".chint span:nth-child(3)").textContent = Keys.label("Ctrl+V paste text",this.app.info.platform);
    }
    this.comp.send.onclick = () => this.submit();
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) { e.preventDefault(); this.submit(); }
      else if (e.key === "Escape") { e.preventDefault(); if (this.chat?.visible) this.chat.live(true,true); else this.term?.focus(); }
      else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && this.comp.hist.length) {
        const atTop = !ta.value.slice(0, ta.selectionStart).includes("\n"), atEnd = !ta.value.slice(ta.selectionEnd).includes("\n");
        if (e.key === "ArrowUp" && !atTop) return;
        if (e.key === "ArrowDown" && (!atEnd || this.comp.hi < 0)) return;
        e.preventDefault();
        const h = this.comp.hist;
        this.comp.hi = e.key === "ArrowUp" ? Math.min(h.length - 1, this.comp.hi + 1) : this.comp.hi - 1;
        ta.value = this.comp.hi < 0 ? "" : h[h.length - 1 - this.comp.hi];
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    });
    ta.addEventListener("paste", (e) => {
      const imgs = [...e.clipboardData.items].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean);
      if (!imgs.length) return;
      e.preventDefault();
      if (this.spec.kind !== "claude") return this.app.toast("Drop a file into the message box to insert its path.");
      for (const f of imgs) this.attachBlob(f);
    });
  }

  async attachBlob(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const r = await hex.saveImage(bytes, blob.type);
    if (r.error) return this.app.toast(r.error, "bad");
    this.addThumb(r.path, await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }));
  }
  attachFiles(files) {
    const paths = [];
    for (const f of files) if (IMAGE.test(f) && this.spec.kind === "claude") this.addThumb(f, null); else paths.push(/\s/.test(f) ? `"${f}"` : f);
    if (paths.length) { const ta = this.comp.ta; ta.setRangeText(paths.join(" ") + " ", ta.selectionStart, ta.selectionEnd, "end"); }
    this.comp.ta.focus();
  }
  async addThumb(path, url) {
    url ||= await hex.imageUrl(path);
    const item = { path };
    const t = document.createElement("div");
    t.className = "thumb"; t.title = path;
    t.innerHTML = `<img alt=""><button type="button" title="Remove" aria-label="Remove image">×</button>`;
    t.querySelector("img").src = url || "";
    t.querySelector("button").onclick = () => { this.comp.images = this.comp.images.filter((x) => x !== item); t.remove(); };
    item.el = t;
    this.comp.images.push(item);
    this.comp.thumbs.append(t);
    this.comp.ta.focus();
  }

  async submit() {
    const { ta, images } = this.comp, text = ta.value.replace(/\s+$/, "");
    if (!text && !images.length) return;
    if(this.spec.asleep){
      await this.start();
      for(let i=0;i<60 && this.alive;i++){
        if(this.state==="waiting" && this.app.manager.prompt(this))break;
        await sleep(100);
      }
      if(this.state!=="waiting" || !this.app.manager.prompt(this) || text!==ta.value.trimEnd() || images.length)
        return this.app.toast("Check the resumed terminal before sending. Your draft is saved.");
    }
    if (!this.alive) { this.app.toast("Start this agent first (Enter in the terminal, or the Start button)", "bad"); return; }
    if (this.sending) return;
    if (this.dispatching) {
      this.inputRevision++;
      this.app.toast("Your draft is saved. Check the terminal before sending.","bad");
      return;
    }
    this.inputRevision++; this.lastTyped=Date.now();
    this.sending = true; this.comp.send.disabled = true;
    try {
      const failed = [];
      if (images.length) await this.sendImages(images.map((i) => i.path), failed);
      if (failed.length) this.app.toast(`Could not attach ${failed.length} image${failed.length > 1 ? "s" : ""}`, "bad");
      this.chat?.begin(text || "Image attachment", true);
      if (text) { this.term.paste(text); await sleep(80); }
      hex.write(this.uid, "\r");
      this.terminalDraft=false;
      if (text) { this.comp.hist = [...this.comp.hist.filter((x) => x !== text), text].slice(-50); }
      this.comp.hi = -1;
      ta.value = "";
      for (const i of images) i.el.remove();
      this.comp.images = [];
    } finally { this.sending = false; this.comp.send.disabled = false; ta.focus(); }
  }

  // ------------------------------------------------------------ limit banner
  // Account changes always require a manual selection.
  async limitHit(msg) {
    if (this.spec.kind !== "claude" || this.limitShown) return;
    this.limitShown = true;
    this.app.manager.problem(this,"Usage limit",msg);
    const b = this.el.querySelector(".plimit");
    this.el.querySelector(".pacct").classList.add("limit");
    b.replaceChildren(Object.assign(document.createElement("p"), { textContent: "Limit reached. Checking your other accounts…" }));
    b.hidden = false;
    await this.app.refreshUsage(true, true);
    if (!this.limitShown) return;
    const u = (a) => this.app.usageInfo[a] || {}, pct = (a, k) => u(a)[k]?.utilization ?? 0;
    const others = this.app.accounts.filter((a) => a !== this.spec.account && this.app.authInfo[a]?.loggedIn !== false && !u(a).expired);
    // Usage can't be read (e.g. HTTP 429) -> still offer the account, marked unknown, after the ones known to have room.
    const free = [...others.filter((a) => u(a).five && pct(a, "five") < 100 && pct(a, "week") < 100).sort((x, y) => pct(x, "five") - pct(y, "five")),
      ...others.filter((a) => !u(a).five)];
    const mine = u(this.spec.account), when = resetsIn(pct(this.spec.account, "week") >= 100 ? mine.week?.resets_at : mine.five?.resets_at);
    const p = document.createElement("p");
    p.innerHTML = "<b></b><span></span>";
    p.querySelector("b").textContent = `“${this.spec.account}” hit its limit${when ? ` (${when})` : ""}.`;
    p.querySelector("span").textContent = free.length ? "Switching keeps this conversation going on the other account." : `No other account has room right now.${msg ? ` Claude said: ${msg}` : ""}`;
    const btn = (label, cls, fn) => Object.assign(document.createElement("button"), { type: "button", className: cls, textContent: label, onclick: fn });
    b.replaceChildren(p);
    if (free.length) b.append(btn(`Switch to ${free[0]}  ·  ${u(free[0]).five ? `${Math.round(100 - pct(free[0], "five"))}% left` : "usage unknown"}`, "big-switch", () => { this.clearLimit(); this.app.switchPaneAccount(this, free[0], { ask: false }); }));
    b.append(btn("Dismiss", "ghost", () => this.clearLimit()));
    b.querySelector(".big-switch")?.focus();
  }
  clearLimit() {
    this.limitShown = false;
    this.el.querySelector(".plimit").hidden = true;
    this.el.querySelector(".pacct").classList.remove("limit");
  }

  wireFind() {
    const form = this.el.querySelector(".pfind"), input = form.querySelector("input");
    const go = (back) => input.value && this.search[back ? "findPrevious" : "findNext"](input.value, { decorations: { activeMatchColorOverviewRuler: "#fab283", matchOverviewRuler: "#606060", activeMatchBackground: "#7a4a2a", matchBackground: "#3c3c3c" } });
    form.onsubmit = (e) => { e.preventDefault(); go(false); };
    input.oninput = () => go(false);
    input.onkeydown = (e) => { if (e.key === "Escape") this.closeFind(); if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); go(true); } };
    form.onclick = (e) => { const f = e.target.dataset.f; if (f === "prev") go(true); if (f === "next") go(false); if (f === "close") this.closeFind(); };
  }
  openFind() { if (this.chat?.visible) this.chat.show(false); const f = this.el.querySelector(".pfind"); f.hidden = false; f.querySelector("input").select(); f.querySelector("input").focus(); }
  closeFind() { this.el.querySelector(".pfind").hidden = true; this.search?.clearDecorations(); this.term?.focus(); }

  // ------------------------------------------------------------ process
  async askName() {
    if (this.askedName || this.spec.title !== "~" || !this.app.S.askNames || document.querySelector("dialog[open]")) return;
    this.askedName = true;
    if (!await this.app.nameAgents([this.spec], "Save")) return;
    this.paint();
    if (!this.over.hidden) this.showOverlay();
    this.app.changed();
  }

  async start({ fromAccount, fresh = false, cont = false, automatic = false, manualResume = false } = {}) {
    if (this.alive || this.state === "starting") return;
    if(this.spec.asleep && !fresh){
      if(!await hex.sessionOpen(this.spec.account,this.spec.sessionId))
        return this.app.toast("The saved conversation is missing. Sleep preserved.");
      if(this.alive || !this.spec.asleep)return;
    }
    const waking=!!this.spec.asleep && !fresh;
    delete this.spec.asleep;
    this.backgroundRisk=!!this.spec.backgroundRisk;
    this.idleConfirmed=false;
    if (!automatic) this.askName();
    this.mount();
    this.resumeTrust?.dispose();
    this.chat?.reset();
    this.set("starting");
    this.exitCode = null; this.activity = ""; this.over.hidden = true;
    const restoring = !fresh && this.spec.kind === "claude" && this.spec.sessionId;
    const s = this.spec;
    this.lastReply=null; this.bossStatus="";
    this.terminalDraft=false;
    this.lastTyped=0; this.inputRevision=0; this.interrupted=false;
    if(this.limitShown) this.clearLimit();
    this.finished=false;
    this.needsInput=false;
    const res = await hex.start(this.uid, { waking,bossLaunch:!!this.bossLaunch,manager:this.app.manager?.id===this.uid, kind: s.kind, cwd: s.cwd, account: s.account, codexAccount: s.codexAccount, provider: s.provider, model: s.model, effort: s.effort,
      fromAccount, resume: fresh ? null : s.sessionId, continue: cont || this.continueOnce, cols: this.term.cols, rows: this.term.rows });
    if (res.error) { if(waking)this.spec.asleep=true; this.set("failed"); this.activity = res.error; this.showOverlay(); this.app.toast(res.error, "bad"); return; }
    Object.assign(this, { pid: res.pid, codexNotify:res.codexNotify, startedAt: res.startedAt, lastActivity: Date.now() });
    this.continueOnce = false;
    if (res.sessionId) s.sessionId = res.sessionId;
    const sameDirectory = res.cwd === s.cwd;
    if (res.cwd) s.cwd = res.cwd;
    if (restoring && res.sessionId === restoring) {
      this.chat.restore(restoring);
      if (manualResume && !automatic && sameDirectory) this.resumeTrust = new ResumeTrust(this);
    }
    if (res.note) this.app.toast(res.note);
    this.app.changed();
  }

  async sleepAgent(delay=0) {
    const pid=this.pid, id=this.spec.sessionId, revision=this.inputRevision;
    const safe=()=>this.app.panes.get(this.uid)===this && pid===this.pid && id===this.spec.sessionId &&
      revision===this.inputRevision && canSleep(this,this.app.manager,Date.now(),delay);
    if(this.sleeping)return false;
    this.sleeping=true;
    try {
      if(safe() && await hex.sleepCheck(this.uid,pid,id) && safe()){
        this.spec.asleep=true;
        if(await hex.sleepStop(this.uid,pid,id)){
          this.app.changed();
          return true;
        }
        delete this.spec.asleep;
      }
      if(!delay)this.app.toast("Keep awake until the conversation is saved, finished and free of tasks or drafts.");
      return false;
    } finally { this.sleeping=false; }
  }

  async stop() { this.resumeTrust?.dispose(); if (this.alive || this.pid) { await hex.kill(this.uid); } }
  async restart() { await this.stop(); await sleep(150); this.term?.reset(); this.state = "idle"; this.start(); }

  write(d) {
    if (this.state === "starting") this.set(this.spec.kind === "claude" ? "waiting" : "running");
    this.lastActivity = Date.now();
    this.term.write(d);
    if (this.spec.kind === "claude" && !this.limitShown && /limit/i.test(d)) {
      const plain = d.replace(/\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g, "");
      if (LIMIT.test(plain)) this.limitHit(plain.match(LIMIT)[0].trim());
    }
  }

  exited(code, killed) {
    this.resumeTrust?.dispose();
    this.exitCode = code; this.pid = null;
    this.set(killed ? "stopped" : code === 0 ? "completed" : "failed");
    if (!killed && code !== 0) this.app.notify(this, `exit:${this.startedAt}`, "error", `${this.spec.title} exited unexpectedly`, `Exit code ${code}`);
    this.term?.write(`\r\n\x1b[90m[${killed ? "stopped" : `ended with code ${code}`}]\x1b[0m\r\n`);
    this.showOverlay();
  }

  // Claude's own hook events drive the agent state.
  event(e) {
    this.resumeTrust?.dispose();
    this.chat?.event(e);
    if(e.background)this.spec.backgroundRisk=this.backgroundRisk=true;
    this.idleConfirmed=e.event==="Stop" || (this.idleConfirmed && e.type==="idle_prompt");
    if (e.session && e.session !== this.spec.sessionId) { this.spec.sessionId = e.session; this.app.changed(); }
    this.lastActivity = Date.now();
    switch (e.event) {
      case "UserPromptSubmit": this.finished=false; this.needsInput=false; if (this.limitShown) this.clearLimit(); this.turn++; this.turnAt = Date.now(); this.activity = "Thinking"; this.set("running"); break;
      case "PreToolUse": this.activity = e.arg ? `${e.tool}: ${e.arg}` : e.tool; this.set("running"); break;
      case "PostToolUse": if (this.state !== "running") this.set("running"); break;
      case "PermissionRequest":
        this.set("approval"); this.activity = e.tool ? `Approve ${e.tool}${e.arg ? ": " + e.arg : ""}` : "Approval needed";
        this.app.notify(this, `appr:${this.turn}:${e.tool}:${e.arg}`, "approval", `${this.spec.title} needs approval`, this.activity);
        break;
      case "Notification":
        if (e.type === "permission_prompt") {
          this.set("approval");
          this.app.notify(this, `appr:${this.turn}:${e.message}`, "approval", `${this.spec.title} needs approval`, e.message);
        } else if (e.type === "idle_prompt" || e.type === "agent_needs_input" || e.type === "elicitation_dialog") {
          this.needsInput=e.type!=="idle_prompt";
          this.set("waiting");
          this.app.notify(this, `input:${this.turn}:${e.type}`, "approval", `${this.spec.title} is waiting for you`, e.message);
        }
        break;
      case "Stop": {
        this.needsInput=false; this.finished = true;
        this.done = this.app.focus !== this || !document.hasFocus();
        this.activity = "";
        if (this.state === "waiting") { this.paint(); this.app.renderSideSoon(); }
        else this.set("waiting");
        const long = Date.now() - (this.turnAt || 0) > 5000;
        if (long) this.app.notify(this, `done:${this.turn}`, "done", `${this.spec.title} finished`, "Ready for your next message");
        break;
      }
      case "StopFailure":
        this.set(this.pid ? "waiting" : "failed"); this.activity = e.message || "API error"; this.bossStatus="Error";
        // shortcut: matches Claude's error text loosely; tighten if it flags unrelated errors
        if (/limit|quota|usage/i.test(this.activity) && !/rate.?limit|429|overloaded/i.test(this.activity)) this.limitHit(this.activity);
        else if (/auth|login|401|403|expired|credential/i.test(this.activity) && this.app.accounts.length > 1) {
          this.el.querySelector(".pacct").classList.add("limit");
          this.app.toast(`${this.spec.title}: ${this.activity}. Click the “${this.spec.account}” chip on the pane to move it to another account.`, "bad");
        }
        this.app.notify(this, `fail:${this.turn}`, "error", `${this.spec.title} hit an error`, this.activity);
        break;
    }
  }

  set(state) {
    if (state !== "waiting") this.finished = this.done = false;
    if (this.state !== state) { this.state = state; this.paint(); this.app.stateChanged(this); }
  }

  paint() {
    const label = this.statusLabel, tone = label==="Error" ? "bad" : ["Connected","Finished (estimated)"].includes(label) ? "ok" : STATES[this.state][1];
    this.el.dataset.state = tone;
    const title = this.el.querySelector(".ptitle");
    title.textContent = this.displayTitle;
    title.title = this.spec.title + " · Double-click to rename";
    const acct = this.el.querySelector(".pacct");
    const codex = this.spec.kind === "codex";
    acct.hidden = this.spec.kind === "opencode" || this.spec.kind === "shell" || (codex && this.app.codexAccounts.length < 2);
    acct.textContent = codex ? this.spec.codexAccount : this.spec.account;
    const doing = ["running", "approval", "failed"].includes(this.state) ? this.activity : ""; // no stale "Thinking" once it stops
    const meta = [this.spec.kind==="opencode"?"OpenCode":this.spec.kind === "codex" ? "Codex" : this.spec.kind === "shell" ? "shell" : "", label, doing].filter(Boolean).join(" · ");
    const status = this.el.querySelector(".pmeta");
    status.title = meta;
    status.textContent = this.app.studio ? (this.state === "waiting" && !this.finished ? "Ready" : label) : meta;
    const info = this.el.querySelector(".paneInfo"), s = this.spec;
    info.querySelector(".providerInfo").textContent = s.kind === "opencode" ? "OpenCode · "+(s.model||"Mini") : s.kind === "codex" ? ["Codex", this.app.codexAccounts.length > 1 ? s.codexAccount : "Terminal"].join(" · ") : (isDeepseek(s) ? ["DeepSeek"] : ["Claude", s.model, s.account]).filter(Boolean).join(" · ");
    info.lastElementChild.textContent = shortPath(s.cwd, this.app.info.home);
    info.lastElementChild.title = s.cwd || "";
    this.el.querySelector(".dot").title = label;
  }

  showOverlay() {
    const s = this.spec, o = this.over;
    o.replaceChildren();
    const h = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
    const btn = (label, fn, cls = "ghost") => h("button", { type: "button", className: cls, textContent: label, onclick: (e) => { e.stopPropagation(); fn(); } });
    if(this.spec.asleep){
      o.append(h("p",{className:"big",textContent:"Asleep · "+s.title}),btn("Wake",()=>this.start(),"primary"));
    } else if (this.state === "idle") {
      o.append(h("p", { className: "big", textContent: s.title }), h("p", { textContent: `${s.kind === "opencode" ? "OpenCode" : s.kind === "codex" ? "Codex" : s.kind === "shell" ? this.app.info.shell : isDeepseek(s) ? "DeepSeek" : "Claude · " + s.account} · ${s.cwd || ""}` }));
      const row = h("div", { className: "row" });
      if (s.kind === "codex") row.append(btn("Resume Codex…", () => this.start({ cont: true }), "primary"), btn("New conversation", () => this.start({ fresh: true })));
      else if (["opencode","claude"].includes(s.kind) && s.sessionId) row.append(btn("Resume conversation", () => this.start({manualResume:true}), "primary"), btn("New conversation", () => this.start({ fresh: true })));
      else row.append(btn("Start", () => this.start(), "primary"));
      if (s.kind === "claude" && !isDeepseek(s) && this.app.accounts.length > 1) {
        const sel = h("select", { ariaLabel: "Account for this pane", onchange: () => { s.account = sel.value; this.paint(); this.showOverlay(); this.app.changed(); } },
          ...this.app.accounts.map((a) => h("option", { value: a, textContent: `account: ${a}`, selected: a === s.account })));
        row.append(sel);
      }
      o.append(row, h("p", { className: "hint", textContent: "Enter starts it" }));
    } else {
      o.append(h("p", { className: "big", textContent: STATES[this.state][0] }), h("p", { textContent: this.activity || (this.exitCode != null ? `Exit code ${this.exitCode}` : "") }));
      const row = h("div", { className: "row" });
      if (s.kind === "codex") row.append(btn("Resume Codex…", () => this.start({ cont: true }), "primary"), btn("New conversation", () => this.start({ fresh: true })));
      else if (["opencode","claude"].includes(s.kind) && s.sessionId) row.append(btn("Resume", () => this.start({manualResume:true}), "primary"), btn("New conversation", () => this.start({ fresh: true })));
      else row.append(btn("Restart", () => this.start(), "primary"));
      if (s.kind === "claude" && !isDeepseek(s) && this.app.accounts.length > 1) { const sw = btn("Switch account…", () => this.app.paneAccountMenu(this, sw)); row.append(sw); }
      row.append(btn("Close pane", () => this.app.closePane(this)), btn("Dismiss", () => { o.hidden = true; this.term?.focus(); }));
      o.append(row);
    }
    o.hidden = false;
  }

  syncRenderer() {
    // WebGL paints dim default-background cells opaque. Keep the same buffer
    // and use xterm's DOM renderer for wallpaper and desktop transparency.
    if (this.app.hasBackdrop) {
      this.gl?.dispose();
      this.gl = null;
      return;
    }
    if (this.gl || this.webglFallback) return;
    try {
      const gl = new WebglAddon.WebglAddon();
      gl.onContextLoss(() => { this.webglFallback = true; this.gl = null; gl.dispose(); });
      this.term.loadAddon(gl);
      this.gl = gl;
    } catch {
      this.webglFallback = true;
    }
  }

  applySettings() {
    if (!this.term) return;
    this.syncRenderer();
    const S = this.app.S;
    this.scheduleColors();
    Object.assign(this.term.options, { fontSize: Math.max(9, Math.min(28, S.fontSize)), fontFamily: `"${S.fontFamily}", Consolas, monospace`, theme: this.app.palette(this.spec.kind), lineHeight: Math.max(1, Math.min(1.6, S.lineHeight)) });
    this.fitSoon();
  }

  dispose() { this.resumeTrust?.dispose(); clearTimeout(this.colorTimer); this.chat?.dispose(); this.term?.dispose(); this.el.remove(); }
}
