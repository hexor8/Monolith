const $ = (s, r = document) => r.querySelector(s);
const h = (tag, props = {}, ...kids) => {
  const { dataset, ...rest } = props;
  const n = Object.assign(document.createElement(tag), rest);
  if (dataset) Object.assign(n.dataset, dataset);
  n.append(...kids.flat().filter((k) => k != null && k !== false));
  return n;
};
const ibtn = (name, label, onclick, cls = "icon") => { const b = h("button", { type: "button", className: cls, title: label, onclick }); b.innerHTML = icon(name, label); return b; };
const uid = () => crypto.randomUUID();
const ago = (ms) => { if (!ms) return ""; const m = (Date.now() - ms) / 60000; return m < 1 ? "now" : m < 60 ? `${m | 0}m` : m < 1440 ? `${(m / 60) | 0}h` : `${(m / 1440) | 0}d`; };
const dur = (ms) => { const s = Math.max(0, (Date.now() - ms) / 1000) | 0; return s < 3600 ? `${(s / 60) | 0}m ${s % 60}s` : `${(s / 3600) | 0}h ${((s % 3600) / 60) | 0}m`; };
const bytes = (n) => (n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : `${Math.round(n / (1 << 20))} MB`);
const thousands = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
const THEMES = { peach: "#fab283", ember: "#ec5b2b", signal: "#e5484d", mint: "#7fd88f" };
const resetsIn = (iso) => {
  const m = Math.round((new Date(iso) - Date.now()) / 60000);
  if (!iso || !(m > 0)) return "";
  return m >= 1440 ? `resets in ${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `resets in ${Math.floor(m / 60)}h ${m % 60}m` : `resets in ${m}m`;
};
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));

const app = {
  S: null, info: null, USER_BG: "#16200f",
  panes: new Map(), workspaces: [], active: null, focus: null, accounts: [], codexAccounts: [], authInfo: {}, codexAuth: {}, usageInfo: {}, queueStart: [],
  state: { resumeTrust: [], names: {}, layouts: [], closed: [], usageLog: {}, lower: "usage" },
  historyCache: null, shown: [], sel: 0, authWarned: new Set(),

  outputStyle() {
    return this.S.claudeStyle ? {...this.S,fgColor:"#ece9e0",userColor:"#b5e6a5",errorColor:"#ff9992",
      successColor:"#94d99d",warningColor:"#f4c77c",codexColor:"#91ceff"} : this.S;
  },
  palette(kind) {
    const S = this.outputStyle();
    if (kind === "claude" && S.claudeTerminal !== "legacy") {
      // Omitting ANSI slots restores xterm's built-in palette, including after a live switch.
      return { background: this.hasBackdrop ? "#00000000" : S.bgColor, cursorAccent: S.bgColor,
        ...(S.claudeTerminal === "custom" ? TerminalColors.palette(S) : {}) };
    }
    const a = kind === "opencode" ? "#c4a5fc" : kind === "codex" ? S.codexColor : S.claudeStyle ? "#ffa882" : this.accent();
    return { background: this.hasBackdrop ? "#00000000" : S.bgColor, foreground: S.fgColor, cursor: a, cursorAccent: S.bgColor, selectionBackground: "#3c3c3c",
      black: "#1e1e1e", red: S.errorColor, green: S.successColor, yellow: S.warningColor, blue: S.codexColor, magenta: "#9d7cd8", cyan: "#56b6c2",
      white: "#c8c8c8", brightBlack: S.claudeStyle ? "#b9b4ab" : "#808080", brightRed: a, brightGreen: "#9ee6a8", brightYellow: "#f0d399", brightBlue: "#83b4f8",
      brightMagenta: "#b398e3", brightCyan: "#7fd0da", brightWhite: "#ffffff" };
  },

  // ================================================================ persistence
  changed() {
    clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.save(), 400); this.renderBar(); this.renderSideSoon();
    hex.liveSessions([...this.panes.values()].filter((p) => p.alive && p.spec.sessionId).map((p) => p.spec.sessionId));
  },
  snapshot() {
    for (const { spec } of this.panes.values()) this.rememberName(spec);
    return { ...this.state, management:this.manager.snapshot(), v: 1, active: this.active?.id || null,
      workspaces: this.workspaces.map((w) => ({ id: w.id, name: w.name, renamed: w.renamed, tree: w.tree, max: w.max, focus: w.focus,
        panes: Object.fromEntries(Layout.ids(w.tree).map((id) => [id, this.panes.get(id).spec])) })) };
  },
  save() { clearTimeout(this.saveTimer); return hex.saveState(this.snapshot()); },

  restore(saved) {
    for (const k of ["layouts", "closed", "resumeTrust"]) if (Array.isArray(saved[k])) this.state[k] = saved[k];
    if (saved.names && typeof saved.names === "object") this.state.names = saved.names;
    if (saved.usageLog && typeof saved.usageLog === "object") this.state.usageLog = saved.usageLog;
    if (saved.lower === "system") this.state.lower = "system";
    for (const w of saved.workspaces || []) {
      if (!Layout.valid(w.tree) || !w.panes) continue;
      const ids = Layout.ids(w.tree);
      if (!ids.every((id) => w.panes[id])) continue;
      for (const id of ids) {
        const spec = w.panes[id];
        const p = new Pane(this, { ...spec, uid: id, kind: spec.kind === "login" ? "shell" : spec.kind });
        this.panes.set(id, p);
        if (p.spec.kind === "shell" || (this.S.autoResume && !p.spec.asleep && p.spec.kind === "claude")) this.queueStart.push(p); else p.showOverlay();
      }
      this.addWorkspace({ id: w.id, name: w.name, renamed: w.renamed, tree: w.tree, max: ids.includes(w.max) ? w.max : null, focus: ids.includes(w.focus) ? w.focus : ids[0] });
    }
    this.show(this.workspaces.find((w) => w.id === saved.active) || null);
  },

  // ================================================================ workspaces + layout
  addWorkspace(w) {
    w.el = h("div", { className: "ws" });
    w.el.hidden = true;
    $("#stage").append(w.el);
    this.workspaces.push(w);
    this.layout(w);
    return w;
  },

  rememberName(s) {
    if (s.sessionId && s.renamed && s.title && s.title !== "~") this.state.names[s.sessionId] = s.title;
  },
  async nameAgents(specs, action = "Start") {
    if (!this.S.askNames) return true;
    const pending = specs.filter(s => ["claude","codex","opencode"].includes(s.kind) && (!s.title?.trim() || s.title.trim() === "~"));
    if (!pending.length) return true;
    const fields = pending.map((s, i) => ({
      name: "agent" + i, label: (s.kind === "opencode" ? "OpenCode" : s.kind === "codex" ? "Codex" : isDeepseek(s) ? "DeepSeek" : "Claude") + " · " + shortPath(s.cwd, this.info.home),
      value: (s.kind === "opencode" ? "OpenCode " : s.kind === "codex" ? "Codex " : isDeepseek(s) ? "DeepSeek " : "Claude ") + (this.panes.size + i + 1), agentName: true
    }));
    const result = await this.form(pending.length === 1 ? "Name your agent" : "Name your agents", fields, action);
    if (!result) return false;
    pending.forEach((s, i) => {
      s.title = result[fields[i].name];
      s.renamed = true;
      this.rememberName(s);
    });
    return true;
  },
  async open(specs, { tree, name, manualResume = false, background = false } = {}) {
    if (!await this.nameAgents(specs)) return;
    for (const [i, s] of specs.entries()) if (s.worktree) {
      const r = await hex.worktree(s.cwd, s.title);
      if (r.error) {
        this.toast(i ? `Only ${i} of ${specs.length} agents started. ${r.error}` : r.error, "bad");
        if (!i) return;
        specs = specs.slice(0, i); // the ones that already have a worktree still start
        break;
      }
      s.cwd = r.cwd; delete s.worktree;
      this.toast(`${s.title || "Agent"} works on branch ${r.branch}, from the last commit`);
    }
    const ps = specs.map((s) => { const p = new Pane(this, s); this.panes.set(p.uid, p); return p; });
    const ids = ps.map((p) => p.uid);
    const t = tree ? Layout.remap(tree.t, Object.fromEntries(tree.ids.map((o, i) => [o, ids[i]]))) : Layout.preset(ids);
    const w = this.addWorkspace({ id: uid(), name: name || "", renamed: !!name, tree: t, max: null, focus: ids[0] });
    if (!background) this.show(w);
    ps.forEach((p) => p.start({manualResume}));
    this.changed();
    return w;
  },

  show(w) {
    if (w && this.active !== w) this.revealGroup = w.id;
    this.active = w;
    $("#home").hidden = !!w;
    for (const x of this.workspaces) x.el.hidden = x !== w;
    if (w) { this.layout(w); this.focusPane(this.panes.get(w.focus) || this.panes.get(Layout.ids(w.tree)[0]), true); }
    else { this.focus?.el.classList.remove("focus"); this.focus = null; this.refreshHome(); $("#go").focus(); }
    if (!w) this.watchHeader();
    this.renderBar(); this.renderSideSoon();
  },

  layout(w) {
    const build = (n) => {
      if (n.t === "pane") return h("div", { className: "cell" }, this.panes.get(n.id).el);
      const box = h("div", { className: `split ${n.dir}` });
      n.kids.forEach((k, i) => {
        if (i) box.append(this.divider(w, n, i, box));
        const c = build(k);
        c.style.flex = `${n.sizes[i]} 1 0`;
        box.append(c);
      });
      return box;
    };
    w.el.classList.toggle("multi", Layout.ids(w.tree).length > 1);
    w.el.replaceChildren(w.max ? h("div", { className: "cell" }, this.panes.get(w.max).el) : build(w.tree));
    const ids = Layout.ids(w.tree);
    for (const [i, id] of ids.entries()) {
      const p = this.panes.get(id);
      p.position = ids.length > 1 ? i + 1 : null;
      p.el.querySelector(".ptitle").textContent = p.displayTitle;
      p.el.querySelector('[data-a="max"]').innerHTML = icon(w.max === id ? "unmax" : "max", w.max === id ? "Restore layout" : "Maximize");
      if (!w.el.hidden) p.mount();
    }
    if (this.active === w) this.watchHeader();
  },

  divider(w, node, i, box) {
    const d = h("div", { className: "divider", role: "separator", title: "Drag to resize, double-click to even out" });
    d.addEventListener("pointerdown", (e) => {
      e.preventDefault(); d.setPointerCapture(e.pointerId); d.classList.add("drag");
      const rect = box.getBoundingClientRect(), total = node.dir === "h" ? rect.width : rect.height;
      const start = node.dir === "h" ? e.clientX : e.clientY, a = node.sizes[i - 1], b = node.sizes[i];
      const cells = [...box.children].filter((c) => !c.classList.contains("divider"));
      const move = (ev) => {
        const delta = ((node.dir === "h" ? ev.clientX : ev.clientY) - start) / total;
        const na = Math.min(a + b - 0.08, Math.max(0.08, a + delta));
        node.sizes[i - 1] = na; node.sizes[i] = a + b - na;
        cells[i - 1].style.flex = `${node.sizes[i - 1]} 1 0`; cells[i].style.flex = `${node.sizes[i]} 1 0`;
      };
      d.addEventListener("pointermove", move);
      d.addEventListener("pointerup", () => { d.classList.remove("drag"); d.removeEventListener("pointermove", move); this.changed(); }, { once: true });
    });
    d.addEventListener("dblclick", () => { const s = (node.sizes[i - 1] + node.sizes[i]) / 2; node.sizes[i - 1] = node.sizes[i] = s; this.layout(w); this.changed(); });
    return d;
  },

  wsOf(p) { return this.workspaces.find((w) => Layout.ids(w.tree).includes(p.uid)); },

  focusPane(p, fromShow = false, keepFocus = false) {
    if (!p) return;
    const w = this.wsOf(p);
    if (w && w !== this.active && !fromShow) { w.focus = p.uid; this.show(w); this.changed(); return; }
    if (this.focus !== p) {
      this.focus?.el.classList.remove("focus");
      if (this.focus) this.focus.askedName = false;
      this.focus = p;
      p.el.classList.add("focus");
      if (w && w.focus !== p.uid) { w.focus = p.uid; this.changed(); }
      this.historyCache = null;
      this.renderSideSoon();
    }
    if (p.done) { p.done = false; this.renderSideSoon(); }
    if (this.ready) p.askName();
    if (!keepFocus && !document.activeElement?.closest?.(".pfind, .pcomp, dialog, #side")) p.focusInput();
  },

  async split(p, dir, kind) {
    const w = this.wsOf(p);
    if (!w) return;
    const s = p.spec;
    const spec = { kind: kind || (s.kind === "login" ? "shell" : s.kind), cwd: s.cwd, codexAccount: s.kind === "codex" ? s.codexAccount : this.S.codexAccount, account: kind === "claude" && (s.kind !== "claude" || isDeepseek(s)) ? this.S.account : s.account, model: (kind||s.kind)==="opencode" ? (s.kind==="opencode"?s.model:"") : s.model, effort: s.effort };
    if (!await this.nameAgents([spec]) || !this.panes.has(p.uid)) return;
    const n = new Pane(this, spec);
    this.panes.set(n.uid, n);
    w.tree = Layout.split(w.tree, p.uid, n.uid, dir);
    w.max = null;
    this.layout(w);
    this.focusPane(n);
    n.start();
    this.changed();
  },

  // Splitting asks what goes in the new space: a new agent, or one already running in another tab.
  splitPicker(p, dir, anchor) {
    const w = this.wsOf(p);
    if (!w) return;
    const here = new Set(Layout.ids(w.tree)), acct = p.spec.kind === "claude" && !isDeepseek(p.spec) ? p.spec.account : this.S.account;
    const running = [...this.panes.values()].filter((x) => !here.has(x.uid) && x.alive);
    this.menu(anchor, [{ head: dir === "h" ? "Split right" : "Split down" },
      [`New Claude agent  ·  ${acct}`, () => this.split(p, dir, "claude")],
      ...(this.info.openCode ? [["New OpenCode agent",()=>this.split(p,dir,"opencode")]] : []),
      ["New Codex agent", () => this.split(p, dir, "codex")],
      ["New " + this.info.shell, () => this.split(p, dir, "shell")],
      ...(running.length ? [null, { head: "Move a running agent here" }, ...running.map((x) => [`${x.spec.title}  ·  ${STATES[x.state][0]}`, () => this.moveInto(x, p, dir)])] : [])]);
  },
  // Moves a pane (process and all) out of its tab and next to p. Nothing restarts.
  moveInto(x, p, dir) {
    const from = this.wsOf(x), to = this.wsOf(p);
    if (!from || !to || from === to) return;
    from.tree = Layout.remove(from.tree, x.uid);
    if (!from.tree) { this.workspaces.splice(this.workspaces.indexOf(from), 1); from.el.remove(); }
    else { if (from.max === x.uid) from.max = null; if (from.focus === x.uid) from.focus = Layout.ids(from.tree)[0]; this.layout(from); }
    to.tree = Layout.split(to.tree, p.uid, x.uid, dir); to.max = null;
    this.layout(to); this.focusPane(x); this.changed();
  },

  separate(w) {
    if (!this.workspaces.includes(w)) return;
    const ids = Layout.ids(w.tree);
    if (ids.length < 2) return;
    const focused = w.focus, position = this.workspaces.indexOf(w);
    w.tree = Layout.leaf(ids[0]);
    w.focus = ids[0]; w.max = null;
    this.layout(w);
    const singles = ids.slice(1).map(id => this.addWorkspace({
      id: uid(), name: "", renamed: false, tree: Layout.leaf(id), max: null, focus: id
    }));
    this.workspaces.splice(-singles.length);
    this.workspaces.splice(position + 1, 0, ...singles);
    if (this.active === w) this.show(this.wsOf(this.panes.get(focused)) || w);
    this.changed();
  },

  async closePane(p, ask = true) {
    if (ask && p.alive && !(await this.confirm(`Close “${p.spec.title}”?`, p.spec.kind === "claude" ? "Claude stops. The conversation is saved and stays under Recently closed." : p.spec.kind === "opencode" ? "OpenCode stops. Resume from Recently closed." : p.spec.kind === "codex" ? "Codex stops. Use Resume Codex to reopen a saved chat." : "The shell and anything running in it stop.", "Close"))) return p.focusInput();
    await p.stop();
    this.rememberName(p.spec);
    if (["claude","opencode"].includes(p.spec.kind) && p.spec.sessionId)
      this.state.closed = [{ ...p.spec, at: Date.now() }, ...this.state.closed.filter((c) => c.sessionId !== p.spec.sessionId)].slice(0, 40);
    const w = this.wsOf(p);
    this.manager.remove(p);
    this.panes.delete(p.uid); p.dispose();
    if (this.focus === p) this.focus = null;
    if (w) {
      w.tree = Layout.remove(w.tree, p.uid);
      if (!w.tree) { this.workspaces.splice(this.workspaces.indexOf(w), 1); w.el.remove(); this.show(this.active === w ? this.workspaces.at(-1) || null : this.active); }
      else { if (w.max === p.uid) w.max = null; this.layout(w); if (this.active === w) this.focusPane(this.panes.get(w.focus) || this.panes.get(Layout.ids(w.tree)[0])); }
    }
    this.changed();
  },

  async closeWorkspace(w) {
    const ps = Layout.ids(w.tree).map((id) => this.panes.get(id));
    const live = ps.filter((p) => p.alive).length;
    if (live && !(await this.confirm("Close this tab?", `${live} running pane${live > 1 ? "s" : ""} will stop. Claude conversations stay under Recently closed.`, "Close tab"))) return;
    for (const p of ps) await this.closePane(p, false);
  },

  toggleMax(p) {
    const w = this.wsOf(p);
    if (!w || Layout.ids(w.tree).length < 2) return;
    w.max = w.max === p.uid ? null : p.uid;
    this.layout(w); this.focusPane(p); this.changed();
  },

  quad(p, anchor) {
    this.focusPane(p);
    const missing = 4 - Layout.ids(this.active.tree).length;
    if (missing <= 0) return this.applyPreset(4);
    this.menu(anchor, [
      { head: "2 × 2 · Keep existing panes" },
      ["Fill with Claude", () => this.applyPreset(4, "claude")],
      ...(this.info.openCode ? [["Fill with OpenCode",()=>this.applyPreset(4,"opencode")]] : []),
      ["Fill with Codex", () => this.applyPreset(4, "codex")],
      ...(missing > 1 ? [["Alternate Claude and Codex", () => this.applyPreset(4, "alternate")]] : []),
    ]);
  },

  async applyPreset(n, provider) {
    let w = this.active;
    if (!w) return this.open(Array.from({ length: n }, () => this.launchSpec()));
    let ids = Layout.ids(w.tree);
    if (ids.length > n) {
      const extra = ids.slice(n).map((id) => this.panes.get(id));
      const live = extra.filter((p) => p.alive).length;
      if (!(await this.confirm(`Switch to ${n} pane${n > 1 ? "s" : ""}?`, `${extra.length} pane${extra.length > 1 ? "s" : ""} will close${live ? ` (${live} running)` : ""}.`, "Switch"))) return;
      for (const p of extra) await this.closePane(p, false);
      w = this.active; ids = Layout.ids(w.tree);
    }
    const base = this.panes.get(w.focus)?.spec || this.launchSpec();
    const additions = [];
    while (ids.length + additions.length < n) {
      const previous = additions.at(-1) || this.panes.get(ids.at(-1)).spec;
      const kind = provider === "alternate" ? (previous.kind === "claude" ? "codex" : "claude")
        : provider || (base.kind === "login" ? "claude" : base.kind);
      additions.push({ kind, cwd: base.cwd, codexAccount: base.kind === "codex" ? base.codexAccount : this.S.codexAccount, account: base.kind === "claude" && !(provider && isDeepseek(base)) ? base.account : this.S.account, model: kind==="opencode" && base.kind!=="opencode" ? "" : base.model, effort: base.effort });
    }
    if (!await this.nameAgents(additions)) return;
    for (const spec of additions) {
      const p = new Pane(this, spec);
      this.panes.set(p.uid, p); ids.push(p.uid); p.start();
    }
    w.tree = Layout.preset(ids); w.max = null;
    this.layout(w); this.changed();
  },

  async saveLayout() {
    const w = this.active;
    if (!w) return this.toast("Open a workspace first");
    const r = await this.form("Save layout", [{ name: "name", label: "Name", value: w.name || `Layout ${this.state.layouts.length + 1}` }], "Save");
    if (!r?.name) return;
    const ids = Layout.ids(w.tree);
    const panes = ids.map((id) => { const s = this.panes.get(id).spec; return { view: s.view, kind: s.kind === "login" ? "shell" : s.kind, cwd: s.cwd, account: s.account, codexAccount: s.codexAccount, model: s.model, effort: s.effort, title: s.renamed ? s.title : "", renamed: s.renamed }; });
    this.state.layouts = [...this.state.layouts.filter((l) => l.name !== r.name), { name: r.name, tree: { t: w.tree, ids }, panes }];
    this.changed(); this.toast(`Saved “${r.name}”`);
  },
  loadLayout(l) { this.open(l.panes.map((s) => ({ ...s })), { tree: l.tree, name: l.name }); },

  moveFocus(dir) {
    const w = this.active;
    if (!w || !this.focus || w.max) return;
    const r0 = this.focus.el.getBoundingClientRect(), c0 = [r0.left + r0.width / 2, r0.top + r0.height / 2];
    let best = null, bestD = Infinity;
    for (const id of Layout.ids(w.tree)) {
      const p = this.panes.get(id);
      if (p === this.focus) continue;
      const r = p.el.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2];
      const dx = c[0] - c0[0], dy = c[1] - c0[1];
      const ok = { left: dx < -5, right: dx > 5, up: dy < -5, down: dy > 5 }[dir];
      const d = dir === "left" || dir === "right" ? Math.abs(dx) + 2 * Math.abs(dy) : Math.abs(dy) + 2 * Math.abs(dx);
      if (ok && d < bestD) { best = p; bestD = d; }
    }
    if (best) this.focusPane(best);
  },

  // ================================================================ pane actions
  sleepItems(p){
    if(p.spec.asleep)return [["Wake",()=>p.start()]];
    return p.alive && p.spec.kind==="claude" ? [["Sleep",()=>p.sleepAgent()]] : [];
  },
  paneAction(p, a, anchor) {
    if (a === "actions") this.menu(anchor, [
      ["Split right…", () => this.splitPicker(p, "h", anchor)],
      ["Split down…", () => this.splitPicker(p, "v", anchor)],
      ["Four equal panes…", () => this.quad(p, anchor)],
      ["Maximize / restore", () => this.toggleMax(p)],
      ...(p.chat || (p.spec.kind === "codex" && this.codexAccounts.length > 1) ? [["Switch account…", () => this.paneAccountMenu(p, anchor)]] : []),
      ...this.sleepItems(p),
      ["Rename", () => this.renamePane(p)], ["Close pane", () => this.closePane(p)]
    ]);
    if (a === "splitR") this.splitPicker(p, "h", anchor);
    if (a === "splitD") this.splitPicker(p, "v", anchor);
    if (a === "quad") this.quad(p, anchor);
    if (a === "max") this.toggleMax(p);
    if (a === "restart") this.restartPane(p);
    if (a === "close") this.closePane(p);
  },
  async restartPane(p) {
    if (p.alive && !(await this.confirm(`Restart “${p.spec.title}”?`, p.spec.kind === "claude" ? "Claude stops and starts again on the same conversation." : p.spec.kind === "opencode" ? "OpenCode restarts with the same session." : p.spec.kind === "codex" ? "Codex starts a new conversation." : "The shell stops and starts again.", "Restart"))) return;
    p.restart();
  },
  async renamePane(p) {
    const r = await this.form("Rename", [{ name: "title", label: "Name", value: p.spec.title }], "Rename");
    if (r?.title) { p.spec.title = r.title.slice(0, 60); p.spec.renamed = true; p.paint(); this.changed(); }
  },
  async renameWorkspace(w) {
    const r = await this.form("Rename tab", [{ name: "name", label: "Name", value: this.wsName(w) }], "Rename");
    if (r?.name) { w.name = r.name.slice(0, 40); w.renamed = true; this.changed(); }
  },
  wsName(w) {
    if (w.renamed && w.name) return w.name;
    const ids = Layout.ids(w.tree), first = this.panes.get(ids[0]);
    return `${first?.spec.title || "Workspace"}${ids.length > 1 ? ` +${ids.length - 1}` : ""}`;
  },

  stateChanged(p) {
    this.renderBar(); this.renderSideSoon();
  },

  // ================================================================ notifications + toasts
  async notify(p, key, kind, title, body) {
    if (p.notified.has(key)) return;
    p.notified.add(key);
    const want = { done: this.S.notifyDone, approval: this.S.notifyApproval, error: this.S.notifyError }[kind];
    if (!want || (document.hasFocus() && this.focus === p)) return;
    // HexNotch shows Claude's alerts from Claude's own hook events; a Windows pop-up too would be a duplicate.
    if (this.S.notch && p.spec.kind === "claude" && kind !== "error" && (await hex.notchAlive())) return;
    const n = new Notification(title, { body: body || "", silent: kind === "done" });
    n.onclick = () => { window.focus(); this.focusPane(p); };
  },
  toast(msg, tone = "") {
    const t = h("div", { className: `toast ${tone}`, textContent: msg, role: "status" });
    $("#toasts").append(t);
    setTimeout(() => t.classList.add("out"), 2600);
    setTimeout(() => t.remove(), 3000);
  },

  // ================================================================ dialogs
  modal(title, body, actions) {
    return new Promise((resolve) => {
      const d = h("dialog", { className: "modal" });
      const form = h("form", { method: "dialog" }, h("h2", { textContent: title }), body,
        h("div", { className: "actions" }, actions.map((a) => h("button", { value: a.value, formNoValidate: !a.value, className: a.kind || "ghost", textContent: a.label, autofocus: !!a.focus }))));
      d.append(form);
      document.body.append(d);
      d.addEventListener("close", () => {
        const v = d.returnValue, vals = Object.fromEntries(new FormData(form));
        d.remove(); resolve(v ? { action: v, values: vals } : null);
        if (!document.querySelector("dialog[open]")) this.focus?.focusInput();
      });
      d.showModal();
      const first = form.querySelector("input[data-agent-name]");
      if (first) { first.focus(); first.select(); }
    });
  },
  async confirm(title, text, ok, danger = false) {
    const r = await this.modal(title, h("p", { className: "muted", textContent: text }),
      [{ label: "Cancel", value: "" }, { label: ok, value: "ok", kind: danger ? "danger" : "primary", focus: true }]);
    return r?.action === "ok";
  },
  async showChanges(p) {
    const r = await hex.changes(p.spec.cwd);
    if (r.error) return this.toast(r.error, "bad");
    const lines = r.diff ? r.diff.split("\n") : [], shown = lines.slice(0, 5000);
    let header = false;
    const rows = shown.map((l) => {
      if (l.startsWith("diff --git ")) header = true; else if (l.startsWith("@@")) header = false;
      const kind = header ? "file" : l.startsWith("@@") ? "hunk" : l[0] === "+" ? "add" : l[0] === "-" ? "del" : "";
      return h("span", { className: kind, textContent: l + "\n" });
    });
    const files = lines.filter((l) => l.startsWith("diff --git ")).length;
    const about = [files === 1 ? "1 file" : `${files} files`, r.branch && `branch ${r.branch}`, r.sinceStart ? "since the agent's branch started" : "since the last commit",
      (r.cut || shown.length < lines.length) && "only the first part is shown"].filter(Boolean).join(" · ");
    await this.modal(`Changes · ${p.spec.title}`, h("div", {}, h("p", { className: "muted small", textContent: files ? about : "No changes " + (r.sinceStart ? "since the agent's branch started." : "since the last commit.") }),
      files ? h("pre", { className: "diff", tabIndex: 0 }, rows) : null), [{ label: "Close", value: "", focus: true }]);
  },
  fieldsEl(fields) {
    return h("div", { className: "fields" }, fields.map((f) => {
      if (f.type === "checkbox") return h("label", { className: "check" }, h("input", { type: "checkbox", name: f.name, checked: !!f.value, value: "on" }), f.label);
      const input = f.type === "textarea" ? h("textarea", { name: f.name, value: f.value || "", rows: 6 })
        : f.options ? h("select", { name: f.name }, f.options.map((o) => h("option", { value: o[0], textContent: o[1], selected: o[0] === f.value })))
          : h("input", { name: f.name, value: f.value || "", placeholder: f.placeholder || "", autocomplete: "off" });
      if (f.agentName) {
        input.dataset.agentName = "true";
        input.required = true;
        input.maxLength = 60;
        input.oninput = () => input.setCustomValidity(!input.value.trim() || input.value.trim() === "~" ? "Enter an agent name" : "");
        input.onkeydown = e => {
          if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); input.form.requestSubmit(input.form.querySelector(".primary")); }
        };
      }
      return h("label", {}, h("span", { textContent: f.label }), input);
    }));
  },
  async form(title, fields, ok) {
    const r = await this.modal(title, this.fieldsEl(fields), [{ label: "Cancel", value: "" }, { label: ok, value: "ok", kind: "primary" }]);
    if (r?.action !== "ok") return null;
    for (const f of fields) if (f.type === "checkbox") r.values[f.name] = r.values[f.name] === "on";
    for (const k of Object.keys(r.values)) if (typeof r.values[k] === "string") r.values[k] = r.values[k].trim();
    return r.values;
  },

  // ================================================================ top bar
  get studio() { return this.S.studio && !this.S.classic; },
  // Share the topmost pane headers with window controls. Track the actual
  // corners, since splits can be nested, dragged or temporarily maximized.
  watchHeader() {
    this.headerObserver ??= new ResizeObserver(() => this.alignHeader());
    this.headerObserver.disconnect();
    for (const el of [$("#bar"), $("#side"), $("#stage"), ...(this.active?.el.querySelectorAll(".pane") || [])])
      this.headerObserver.observe(el);
    this.alignHeader();
  },
  alignHeader() {
    if (!this.studio) return;
    const bar = $("#bar"), side = $("#side"), left = this.S.sidebar && this.S.sideLeft;
    const panes = [...(this.active?.el.querySelectorAll(".pane") || [])];
    const boxes = panes.map(p => p.getBoundingClientRect());
    const top = $("#stage").getBoundingClientRect().top;
    const right = !this.S.sideLeft && this.S.sidebar;
    const lead = bar.offsetLeft; // room for the window buttons, on a Mac at the left
    const caption = this.info.platform === "darwin" ? 0 : this.info.desktopGlass ? 120 : Math.ceil(14400 / this.S.uiScale);
    const last = boxes.findIndex(b => Math.abs(b.top - top) < 1 && b.right >= innerWidth - 1);
    const firstWidth = boxes[0]?.width ?? innerWidth;
    const room = (left ? side.offsetWidth : firstWidth - (last === 0 ? caption : 0)) - lead;
    const detached = !panes.length || (!right && last >= 0 && boxes[last].width < caption + 194) || (!left && room < 225);
    const free = detached ? innerWidth - caption - 40 : room - (left ? 0 : 200);
    bar.dataset.space = free < 176 ? "small" : free < 220 ? "medium" : free < 280 ? "compact" : free < 510 ? "icons" : "full";
    document.body.classList.toggle("detached", detached);
    document.body.style.setProperty("--tools-width", lead + bar.offsetWidth + "px");
    document.body.style.setProperty("--caption-width", caption + "px");
    panes.forEach((p,i) => {
      p.classList.toggle("drag-edge", !detached && Math.abs(boxes[i].top - top) < 1);
      p.classList.toggle("tools-edge", !detached && !left && i === 0);
      p.classList.toggle("caption-edge", !detached && i === last && !right);
    });
  },
  reviewNext() {
    this.showRecent = false;
    const waiting = [...this.panes.values()].filter(p => p.state === "approval");
    if (!waiting.length) return;
    const target = waiting[(waiting.indexOf(this.focus) + 1) % waiting.length];
    const w = this.wsOf(target);
    if (w.max && w.max !== target.uid) { w.max = null; this.layout(w); this.changed(); }
    this.focusPane(target);
    if (target.chat?.visible) target.chat.live(true);
    target.focusInput();
  },
  renderBar() {
    $("#acctBtn .lbl").textContent = this.S.account;
    const where = this.active ? this.wsName(this.active) : "Home";
    $("#where").textContent = this.studio ? "" : where;
    if (this.studio) {
      const count = [...this.panes.values()].filter(p => p.state === "approval").length;
      $("#attention").hidden = !count;
      $("#attention span").textContent = count === 1 ? "1 needs you" : count + " need you";
      $("#attention").title = "Review pending approvals (" + count + ")";
      $("#attention").ariaLabel = $("#attention").title;
      const n = this.active ? Layout.ids(this.active.tree).length : 0;
      $("#arrange").hidden = !n;
      const visible = this.active?.max ? 1 : n;
      for (const b of $("#arrange").children) b.classList.toggle("selected", +b.dataset.count === visible);
      $("#arrange button").disabled = n < 2;
    }
    document.title = this.active ? `${where} · MONOLITH` : "MONOLITH";
  },

  menu(anchor, items) {
    $("#menu")?.remove();
    const r = anchor.getBoundingClientRect();
    const m = h("div", { id: "menu", role: "menu" }, items.map((it) => !it ? h("hr", { role: "separator" }) : it.head ? h("div", { className: "mhead", textContent: it.head })
      : h("button", { role: "menuitem", textContent: it[0], onclick: () => { close(); it[1](); } })));
    m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 320))}px`; m.style.top = `${r.bottom + 4}px`;
    document.body.append(m);
    if (m.getBoundingClientRect().bottom > innerHeight) m.style.top = Math.max(8, innerHeight - m.offsetHeight - 8) + "px";
    const off = (e) => { if (!m.contains(e.target)) close(); };
    function close() { m.remove(); removeEventListener("pointerdown", off, true); }
    setTimeout(() => addEventListener("pointerdown", off, true));
    m.querySelector("button")?.focus();
    m.addEventListener("keydown", (e) => {
      const b = [...m.querySelectorAll("button")], i = b.indexOf(document.activeElement);
      if (e.key === "Escape") { close(); anchor.focus(); }
      if (e.key === "ArrowDown") { e.preventDefault(); b[(i + 1) % b.length].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); }
    });
  },
  accountMenu(anchor) {
    const items = this.accounts.map((a) => [`${a === this.S.account ? "✓" : "  "} ${a}${this.authInfo[a]?.email ? `  ·  ${this.authInfo[a].email}` : ""}`, () => this.setDefaultAccount(a)]);
    const codex = this.codexAccounts.length > 1 ? [null, { head: "Codex" }, ...this.codexAccounts.map((a) => [`${a === this.S.codexAccount ? "✓" : "  "} ${a}`, () => this.setDefaultAccount(a, "codex")])] : [];
    this.menu(anchor, [...(codex.length ? [{ head: "Claude" }] : []), ...items, ...codex, null,
      ["+ Add Claude account…", () => this.addAccount()], ["+ Add Codex account…", () => this.addAccount("codex")],
      ["Manage accounts…", () => this.openSettings("Accounts")], ["Usage", () => this.setLower("usage")]]);
  },
  paneAccountMenu(p, anchor) {
    if (p.spec.kind === "codex") return this.menu(anchor, [...this.codexAccounts.map((a) => [`${a === p.spec.codexAccount ? "✓" : "  "} ${a}`, () => this.switchCodexAccount(p, a)]),
      ["+ Add Codex account…", () => this.addAccount("codex")]]);
    const tag = (a) => { const i = this.authInfo[a] || {}, u = this.usageInfo[a] || {};
      const week = u.week?.utilization, five = u.five?.utilization;
      return i.loggedIn === false || u.expired ? "  · signed out" : five != null ? `  · 5h ${Math.round(five)}% · week ${Math.round(week ?? 0)}%` : i.loggedIn ? "  · signed in" : ""; };
    const items = this.accounts.map((a) => [`${a === p.spec.account ? "✓" : "  "} ${a}${tag(a)}`, () => this.switchPaneAccount(p, a)]);
    items.push(["+ Add account…", () => this.addAccount()]);
    this.menu(anchor, items);
  },
  async switchPaneAccount(p, a, { ask = true, guard = ()=>true } = {}) {
    if (a === p.spec.account) return;
    const from = p.spec.account;
    if (ask && p.alive && !(await this.confirm(`Move “${p.spec.title}” to ${a}?`, `Claude stops on “${from}” and starts again on “${a}”, continuing this conversation. Anything Claude is doing right now is interrupted.`, "Switch"))) return;
    await p.stop();
    if(!guard()) return false;
    p.spec.account = a;
    p.paint(); this.changed();
    if (p.spec.kind === "claude" && (p.exitCode != null || p.startedAt)) {
      await sleep(200);
      if(!guard()) return false;
      p.term?.reset(); p.state = "idle";
      await p.start({automatic:!ask,fromAccount:from});
      if(p.state==="failed") return false;
    }
    else p.showOverlay();
    p.el.querySelector(".pacct").classList.remove("limit");
    this.toast(p.spec.sessionId && p.spec.kind === "claude"
      ? `Now on ${a}. If Claude says the session belongs to another account, pick “Copy to … and continue”.`
      : `“${p.spec.title}” now runs on ${a}`);
  },
  // Codex keeps chats per account, so a switch can't carry the conversation over.
  async switchCodexAccount(p, a, {ask=true,guard=()=>true}={}) {
    if (a === p.spec.codexAccount) return;
    if (ask && p.alive && !(await this.confirm(`Move “${p.spec.title}” to ${a}?`, `Codex stops on “${p.spec.codexAccount}” and starts a new conversation on “${a}”. The old chat stays on “${p.spec.codexAccount}”.`, "Switch"))) return;
    await p.stop();
    if(!guard()) return false;
    p.spec.codexAccount = a;
    p.paint(); this.changed();
    if (!p.startedAt) return p.showOverlay();
    await new Promise((r) => setTimeout(r, 200));
    if(!guard()) return false;
    p.term?.reset(); p.state = "idle"; await p.start({ fresh: true, automatic:!ask });
    if(p.state==="failed") return false;
  },
  async setDefaultAccount(a, provider = "claude") {
    const codex = provider === "codex";
    await this.apply(codex ? { codexAccount: a } : { account: a });
    $(codex ? "#codexAccount" : "#account").value = a;
    this.renderAccounts();
    this.toast(`New ${codex ? "Codex" : "Claude"} agents use “${a}”. Running agents keep their own account.`);
    if (!codex) this.refreshHome();
  },
  async addAccount(provider = "claude") {
    const codex = provider === "codex";
    // Nobody signed in yet: they want to sign in, not name a second account.
    if ((codex ? this.codexAccounts : this.accounts).length === 1 && (await hex.auth("main", true, provider)).loggedIn === false) return this.signIn(provider, "main");
    const r = await this.form(codex ? "Add a Codex account" : "Add a Claude account", [
      { name: "name", label: "Name (optional)", placeholder: "Work" },
      { name: "share", label: codex ? "Share skills, AGENTS.md and config with the main account" : "Share skills, settings, memory and chat history with the main account", type: "checkbox", value: true },
    ], "Create and sign in");
    if (!r) return;
    const res = await hex.addAccount(r.name, r.share, provider);
    if (res.error) return this.toast(res.error, "bad");
    this[codex ? "codexAccounts" : "accounts"] = await hex.accounts(provider);
    this.fillAccounts();
    this.signIn(provider, res.name);
  },
  // The CLI's own sign-in runs in a pane. During first-run setup, finishing it leads back to the setup screen.
  async signIn(provider, name) {
    const fromSetup = $("#setup").open;
    if (fromSetup) { this.leavingSetup = true; $("#setup").close(); }
    $("#settings").close();
    const w = await this.open([{ kind: "login", provider, account: name, codexAccount: name, cwd: this.info.home, title: `Sign in: ${provider === "codex" ? "Codex" : "Claude"} · ${name}`, renamed: true }]);
    this.setupPane = fromSetup ? Layout.ids(w.tree)[0] : null;
    this.toast("Follow the steps in this pane. Your browser may open.");
  },
  async loginExited(id, code, killed) {
    const p = this.panes.get(id), fromSetup = this.setupPane === id;
    if (fromSetup) this.setupPane = null;
    if (!killed && code !== 0) return this.toast("Sign-in did not finish. Try again from Settings → Accounts.", "bad");
    if (!killed && p) await this.closePane(p, false);
    if (fromSetup) this.openSetup(); else this.checkAccounts();
    if (p?.spec.provider !== "codex") this.refreshUsage(true, true);
  },

  // ================================================================ accounts: one list, shown in first-run setup and Settings → Accounts
  async checkAccounts() {
    [this.accounts, this.codexAccounts] = await Promise.all([hex.accounts(), hex.accounts("codex")]);
    this.fillAccounts(); this.renderAccounts();
    const check = (provider, names, info) => names.map(async (a) => { info[a] = await hex.auth(a, true, provider); this.renderAccounts(); });
    await Promise.all([...check("claude", this.accounts, this.authInfo), ...check("codex", this.codexAccounts, this.codexAuth)]);
  },
  renderAccounts() {
    const button = (textContent, onclick, cls = "ghost sm") => h("button", { type: "button", className: cls, textContent, onclick });
    const section = (provider) => {
      const codex = provider === "codex", label = codex ? "Codex" : "Claude Code";
      const names = codex ? this.codexAccounts : this.accounts, info = codex ? this.codexAuth : this.authInfo;
      const current = codex ? this.S.codexAccount : this.S.account, missing = info[names[0]]?.missing;
      const title = h("h3");
      title.innerHTML = icon(provider);
      title.append(label);
      const rows = names.map((a) => {
        const s = info[a], on = s?.loggedIn;
        const text = !s ? "Checking…" : s.error || (on ? [s.email || "Signed in", s.plan].filter(Boolean).join(" · ") : "Not signed in");
        return h("li", {}, h("b", { textContent: a }), h("span", { className: on ? "ok" : "muted", textContent: text, title: text }),
          names.length > 1 && (a === current ? h("span", { className: "achip", textContent: "new agents" }) : on && button("Use for new", () => this.setDefaultAccount(a, provider))),
          s && button(on ? "Sign in again" : "Sign in", () => this.signIn(provider, a), on ? "ghost sm" : "primary sm"));
      });
      return h("section", {}, h("div", { className: "arow" }, title, h("span", { className: "grow" }), !missing && button("+ Add account", () => this.addAccount(provider))),
        missing ? h("div", { className: "arow" }, h("span", { className: "muted", textContent: `${label} is not installed on this PC.` }), h("span", { className: "grow" }),
          button("How to install", () => hex.openUrl(codex ? "https://developers.openai.com/codex/cli" : "https://code.claude.com/docs/en/setup")), button("Check again", () => this.checkAccounts()))
          : h("ul", {}, rows));
    };
    for (const box of document.querySelectorAll(".accountList")) put(box, section("claude"), section("codex"));
  },
  openSetup() {
    this.leavingSetup = false;
    this.renderAccounts();
    if (!$("#setup").open) $("#setup").showModal();
    $("#setupDone").focus();
    this.checkAccounts();
  },
  async finishSetup() {
    if (this.leavingSetup) return;
    const signedIn = (info) => Object.values(info).some((s) => s.loggedIn);
    const patch = { setupDone: true };
    if (signedIn(this.codexAuth) && !signedIn(this.authInfo)) patch.provider = "codex";
    await this.apply(patch);
    $("#provider").value = this.S.provider;
    this.updateProvider();
    $("#go").focus();
  },

  // ================================================================ wispr
  voice(){
    return dictation(this.info.platform,this.S.dictation,this.info.wispr);
  },
  voiceButton(b){
    const name=this.voice();
    b.hidden=!name;
    b.title=name?"Dictate with "+name:"Dictation unavailable";
    b.setAttribute("aria-label",b.title);
    if(name!=="Wispr Flow"){
      b.classList.remove("rec");
      b.removeAttribute("aria-pressed");
    }
  },
  async wispr() {
    const b = $("#wisprBtn");
    const name=this.voice(), p=this.focus;
    if(!name)return;
    if(!p?.alive || !["claude","codex","opencode"].includes(p.spec.kind))
      return this.toast("Focus a running agent first.");
    if(this.info.platform==="darwin" || name==="Windows voice typing"){
      if(p.comp.el.hidden)p.toggleComposer();
      p.comp.ta.focus({preventScroll:true});
      if(this.info.platform==="darwin")return this.toast(name==="Wispr Flow"?
        "Use your Wispr Flow shortcut in the message box.":"Use your Dictation shortcut. Set it in System Settings → Keyboard → Dictation.");
      if(document.activeElement!==p.comp.ta)return this.toast("Open the message box and press Win + H.");
      const result=await hex.wispr(true);
      return this.toast((result.ok?"":"Press Win + H. ")+"If voice typing does not open, check Settings → Privacy & security → Speech.");
    }
    p.focusInput();
    const r = await hex.wispr();
    if (!r.ok) return this.toast(r.error || "Wispr Flow did not respond", "bad");
    const on = !b.classList.contains("rec");
    b.classList.toggle("rec", on);
    b.setAttribute("aria-pressed", String(on));
    b.title = on ? "Wispr is listening: click to stop and paste" : "Dictate with Wispr Flow";
    this.focus?.focusInput();
  },

  // ================================================================ side panel: agents on top, usage / system below
  renderSideSoon() { if (this.S?.sidebar) { cancelAnimationFrame(this.sideRaf); this.sideRaf = requestAnimationFrame(() => this.renderSide()); } },
  renderSide() {
    if (this.dragging) return;
    if (!this.S.sidebar) return;
    $("#lower").classList.toggle("summary", this.studio && !this.expandedLower);
    if (this.studio && !this.expandedLower) this.renderOverview();
    const side = $("#side");
    if (side.contains(document.activeElement) && document.activeElement.matches("input,textarea,select")) return; // don't wipe typing
    for (const [box, fn] of [["#agentsBody", this.sideAgents], ["#lowerBody", this.state.lower === "system" ? this.sideSystem : this.sideUsage]]) {
      const el = $(box), scroll = el.scrollTop;
      const focused = document.activeElement;
      const card = focused.closest(".agent");
      const previous = card && el.contains(card) ? card.dataset.uid : null;
      fn.call(this, el);
      if (previous) {
        const next = [...el.querySelectorAll(".agent")].find(c => c.dataset.uid === previous);
        const button = [...card.querySelectorAll("button")].indexOf(focused);
        (next?.querySelectorAll("button")[button] || next)?.focus({ preventScroll: true });
      }
      el.scrollTop = scroll;
      if (box === "#agentsBody" && this.revealGroup && this.active?.id === this.revealGroup) {
        const group = el.querySelector(".wsgroup.on");
        if (group) {
          (group.offsetHeight <= el.clientHeight ? group : group.querySelector(".agent.on"))?.scrollIntoView({block:"nearest"});
          this.revealGroup = null;
        }
      }
    }
    for (const b of document.querySelectorAll("#lowerTabs button")) b.setAttribute("aria-selected", String(b.dataset.lower === this.state.lower));
  },
  // Drag the panel's inner edge to change its width, and the bar between agents and usage to change the split.
  wireSide() {
    const drag = (grip, onMove, onEnd) => grip.addEventListener("pointerdown", (e) => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); grip.classList.add("drag");
      const move = (ev) => onMove(ev);
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", () => { grip.classList.remove("drag"); grip.removeEventListener("pointermove", move); onEnd(); }, { once: true });
    });
    const root = document.documentElement.style;
    drag($("#sideGrip"), (ev) => {
      const w = this.S.sideLeft ? ev.clientX : innerWidth - ev.clientX;
      this.S.sideWidth = Math.round(Math.min(Math.max(220, w), Math.min(640, innerWidth - 360)));
      root.setProperty("--side-w", `${this.S.sideWidth}px`);
    }, () => { this.apply({ sideWidth: this.S.sideWidth }); this.focus?.fitSoon(); });
    drag($("#sideSplit"), (ev) => {
      const r = $("#side").getBoundingClientRect();
      this.S.sideSplit = Math.min(0.85, Math.max(0.2, (ev.clientY - r.top) / r.height));
      root.setProperty("--side-split", this.S.sideSplit);
    }, () => this.apply({ sideSplit: this.S.sideSplit }));
    $("#sideGrip").ondblclick = () => this.apply({ sideWidth: this.studio ? 258 : 300 });
    $("#sideSplit").ondblclick = () => this.apply({ sideSplit: 0.6 });
  },
  setLower(tab) {
    this.expandedLower = true;
    this.state.lower = tab;
    this.changed();
    if (!this.S.sidebar) this.apply({ sidebar: true }); else this.renderSide();
    if (tab === "system") this.sampleSystem();
  },
  readings:new Map(),
  usageChoices(){
    return [...this.accounts.map(a=>["claude:"+a,"Claude · "+a]),
      ...this.codexAccounts.map(a=>["codex:"+a,"Codex · "+a]),
      ...(this.info.openCode?[["opencode","OpenCode"]]:[])];
  },
  usageSelection(){
    const s=this.focus?.spec;
    const follow=s?.kind==="codex"?"codex:"+s.codexAccount:s?.kind==="opencode"?"opencode":"claude:"+(this.focus?.chat?s.account:this.S.account);
    const choices=this.usageChoices();
    return choices.find(([k])=>k===this.S.usageChoice) || choices.find(([k])=>k===follow) || choices[0];
  },
  reading(key){
    const prev=this.readings.get(key);
    if(prev && Date.now()-prev.time<180000)return prev.data;
    const pending={time:Date.now(),data:prev?.data};
    this.readings.set(key,pending);
    hex.tracker(...key.split(":")).then(data=>{
      if(this.readings.get(key)!==pending)return;
      pending.data=data;
      this.renderSideSoon();
    });
    return pending.data;
  },
  readingRows(key){
    const u=this.reading(key);
    const text=s=>h("div",{className:"muted small",textContent:s});
    if(!u)return [text("Reading usage…")];
    if(u.error)return [text("Not available · "+u.error)];
    const rows=u.limits.map(l=>this.meter(l.label,l.reset && l.reset<=Date.now()?null:l.percent,l.reset?resetsIn(new Date(l.reset).toISOString()):""));
    if(!rows.length)rows.push(text(key==="opencode"?"No published limit":"Limits not available"));
    if(u.tokens!=null)rows.push(text(u.tokens.toLocaleString()+" tokens"+(key==="opencode"?" in + out":" lifetime")));
    if(u.cost!=null)rows.push(text("Reported cost $"+u.cost.toFixed(3)));
    if(key==="opencode" && this.focus?.spec.kind==="opencode" && /-free$/.test(this.focus.spec.model))rows.push(text("Selected model · Free"));
    rows.push(text(Date.now()-u.at<60000?"Read just now":"Last read "+ago(u.at)+" ago"));
    return rows;
  },
  renderOverview() {
    const [key,label]=this.usageSelection();
    $("#usageChoice").textContent=label+" ▾";
    $("#usageChoice").title=this.S.usageChoice==="follow"?"Following selected agent":label;
    if(!key.startsWith("claude:")){
      $("#usageTime").textContent="";
      $("#usageLink").title="All accounts and usage details";
      put($("#limits"),...this.readingRows(key));
      return this.renderTotals();
    }
    const a=key.slice(7);
    const u = this.usageInfo[a] || {}, last = this.state.usageLog[a]?.at(-1);
    const cached = !!u.error && !u.expired && u.error !== "Not signed in" && this.authInfo[a]?.loggedIn !== false;
    const at = u.at || (cached && last?.t);
    $("#usageTime").textContent = at ? new Date(at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "";
    $("#usageLink").title = a + " · Open all accounts and usage details";
    const rows = [["5 hours","five"],["Weekly","week"]].map(([label,k]) => {
      const reading = !u.error && u[k];
      const reset = reading?.resets_at || (cached && last?.[k+"Reset"]);
      const m = this.meter(label, Date.parse(reset)<=Date.now() ? null : reading?.utilization ?? (cached ? last?.[k] : null));
      if (reset && Date.parse(reset) > Date.now()) m.firstChild.firstChild.after(h("span", {textContent:resetsIn(reset).replace("resets in ","")+" left"}));
      return m;
    });
    const status = u.error === "HTTP 429" ? "Rate limited" : u.error || (at && Date.now()-at>=180000 ? "Last read "+ago(at)+" ago" : "");
    put($("#limits"), ...rows, status ? h("div", {className:"small muted", textContent:status + (cached && at ? " · cached" : "")}) : null);
    this.renderTotals();
  },
  renderTotals() {
    const r = this.totals;
    $("#systemTotals").textContent = r ? `CPU  ${r.cpu == null ? "…" : Math.round(r.cpu)+"%"}    RAM  ${bytes(r.mem.used).replace(" GB","")} / ${bytes(r.mem.total)}` : "Measuring…";
  },

  meter(label, pct, note, split) {
    if (!Number.isFinite(pct)) return h("div", { className: "meter unknown" },
      h("div", {}, h("span", { textContent: label }), h("span", { textContent: "—" })), h("i"));
    const bar = h("b", { className: pct >= 80 ? "hot" : "" });
    bar.style.width = `${Math.min(100, Math.max(0, split ? split.here : pct))}%`;
    const out = split ? h("b", { className: "out" }) : null;
    if (out) out.style.width = `${split.elsewhere}%`;
    return h("div", { className: "meter" }, h("div", {}, h("span", { textContent: label }), h("span", { className: "num", textContent: `${Math.round(pct)}%` })), h("i", {}, bar, out), split ? h("span", { className: "split" }, h("span", { textContent: `This PC ≈ ${Math.round(split.here)}%` }), h("span", { textContent: `Not this PC ≈ ${Math.round(split.elsewhere)}%` })) : null, note ? h("span", { className: "note", textContent: note }) : null);
  },

  reorder(w, id, to) {
    if (!this.workspaces.includes(w)) return;
    if (id) {
      const ids = Layout.ids(w.tree), next = Layout.moved(ids, ids.indexOf(id), to);
      w.tree = Layout.remap(w.tree, Object.fromEntries(ids.map((k,i) => [k,next[i]])));
      this.layout(w);
    } else this.workspaces = Layout.moved(this.workspaces,this.workspaces.indexOf(w),to);
    this.changed();
  },
  moveItems(w,id) {
    const i = id ? Layout.ids(w.tree).indexOf(id) : this.workspaces.indexOf(w);
    const n = id ? Layout.ids(w.tree).length : this.workspaces.length;
    return [[-1,"Move up"],[1,"Move down"]].filter(([d])=>i+d>=0 && i+d<n)
      .map(([d,label])=>[label,()=>this.reorder(w,id,i+d)]);
  },
  beginMove(e,w,id) {
    if (e.button || e.target.closest(".atools,.adetail") || this.dragging) return;
    const el = e.currentTarget, box = $("#agentsBody");
    const group = el.closest(".wsgroup");
    const items = [...(id ? group.querySelectorAll(".agent") : box.querySelectorAll(".wsgroup"))];
    const from = items.indexOf(id ? el : group);
    if (from < 0 || items.length < 2) return;
    const events = new AbortController(), opts = {capture:true,signal:events.signal};
    let line, to = from, moved = false;
    this.dragging = true;
    const end = drop => {
      events.abort();
      line?.remove();
      this.dragging = false;
      if (moved) {
        const prevent = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); };
        window.addEventListener("click",prevent,{once:true,capture:true});
        setTimeout(()=>window.removeEventListener("click",prevent,true),0);
        if (drop && to !== from) this.reorder(w,id,to);
      }
      this.renderSideSoon();
    };
    window.addEventListener("pointermove", ev => {
      if (!moved && Math.hypot(e.clientX-ev.clientX,e.clientY-ev.clientY)<5) return;
      moved = true;
      ev.preventDefault();
      const y = ev.clientY, bounds = box.getBoundingClientRect();
      if (y < bounds.top+22) box.scrollTop -= 12;
      if (y > bounds.bottom-22) box.scrollTop += 12;
      const rects = items.map(item=>item.getBoundingClientRect());
      const slot = rects.filter(r=>y>r.top+r.height/2).length;
      to = slot - Number(slot>from);
      line ??= h("div",{className:"dropLine"});
      Object.assign(line.style,{left:rects[0].left+"px",width:rects[0].width+"px",top:(rects[slot]?.top ?? rects.at(-1).bottom)+"px"});
      document.body.append(line);
    }, opts);
    window.addEventListener("pointerup",ev=>end(box.contains(document.elementFromPoint(ev.clientX,ev.clientY))),opts);
    window.addEventListener("pointercancel",()=>end(false),opts);
    window.addEventListener("blur",()=>end(false),{signal:events.signal});
    window.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.stopImmediatePropagation();end(false);}},opts);
  },
  agentCard(p, n) {
    const s = p.spec, open = this.openCard === p.uid;
    const label = p.spec.asleep ? "Asleep" : p.spec.kind==="opencode" && p.needsInput ? p.statusLabel : this.manager.label(p) || (p.done ? "Finished · New" : !this.S.classic && p.state === "waiting" && !p.finished ? "Ready" : p.statusLabel);
    const provider = isDeepseek(s) ? "DeepSeek" : s.kind === "claude" ? "Claude" : s.kind === "opencode" ? "OpenCode" : s.kind === "codex" ? "Codex" : s.kind === "login" ? "Sign in" : this.info.shell;
    const act = (name, title, fn) => ibtn(name, title, (e) => { e.stopPropagation(); fn(); }, "icon xs");
    const agent = ["claude","codex","opencode"].includes(s.kind);
    if(agent) p.el.querySelector(".ptitle").textContent=p.displayTitle;
    const tools = h("div", { className: "atools" },
      this.manager.pane && agent && p!==this.manager.pane ? act("splitR","Show beside boss",()=>this.manager.show(p)) : null,
      p.alive && agent ? act("stop","Stop turn",()=>this.manager.interrupt(p)) :
      p.alive ? act("stop", "Stop", () => p.stop()) : act("play", "Start", () => { this.focusPane(p); p.start(); }),
      act("folder", "Open folder", () => hex.openDir(s.cwd)),
      p.term ? act("copy", "Copy output", () => { hex.clipWrite(p.screenText()); this.toast("Copied the output"); }) : null);
    const select = () => {
      if(p.spec.asleep)void p.start();
      const w = this.wsOf(p);
      if (w?.max && w.max !== p.uid) { w.max = null; this.layout(w); this.changed(); }
      this.focusPane(p);
      p.focusInput();
    };
    const details = () => {
      this.openCard = this.openCard === p.uid ? null : p.uid;
      this.renderSide();
    };
    const card = h("div", { className: `agent ${p === this.focus ? "on" : ""} ${open ? "open" : ""}`, dataset: { uid: p.uid, kind: s.kind, state: p.el.dataset.state, ...(isDeepseek(s) && { provider: "deepseek" }) }, tabIndex: 0, role: "button", ariaExpanded: String(open),
      onpointerdown: e => this.beginMove(e,this.wsOf(p),Layout.ids(this.wsOf(p).tree).length>1 ? p.uid : null),
      title: "Click to focus · Double-click or Space for details",
      onclick: (e) => {
        if (e.target.closest(".atools, .adetail")) return;
        select();
        // A focus change rebuilds the row between clicks, so track the pane too.
        const last = this.lastAgentClick;
        if (e.detail === 2 || (last?.uid === p.uid && e.timeStamp - last.at < 400)) {
          this.lastAgentClick = null;
          details();
        } else this.lastAgentClick = { uid: p.uid, at: e.timeStamp };
      },
      oncontextmenu: (e) => {
        e.preventDefault();
        const group = this.wsOf(p);
        this.menu(card, [
          ...this.manager.menu(p), ...this.sleepItems(p),
          ...this.moveItems(group,Layout.ids(group.tree).length>1 ? p.uid : null),
          ...(group && Layout.ids(group.tree).length > 1 ? [["Separate", () => this.separate(group)]] : []),
          [open ? "Hide details" : "Show details", details],
          ["Rename", () => this.renamePane(p)], ["Restart", () => this.restartPane(p)], ["Show changes", () => this.showChanges(p)],
          ...(s.kind === "claude" || (s.kind === "codex" && this.codexAccounts.length > 1) ? [["Switch account…", () => this.paneAccountMenu(p, card)]] : []),
          ...(p.alive ? [["Stop process", () => p.stop()]] : []), ["Close pane", () => this.closePane(p)]]);
      },
      onkeydown: (e) => {
        if (e.target !== card || !["Enter", " "].includes(e.key)) return;
        e.preventDefault();
        if (e.key === " ") details(); else select();
      } },
      h("div", { className: "arow" }, h("i", { className: "tdot" }), h("b", { className: "aname", textContent: p.displayTitle, title: s.cwd }), h("span", { className: "provider", textContent: provider }), tools),
      h("div", { className: "arow sub" }, this.studio ? h("span", {className:"agentKind",textContent:provider}) : null, h("span", { className: p.done ? "astate unseen" : "astate", textContent: label }), !this.S.classic && s.kind !== "claude" ? null : s.kind === "shell" ? h("span", { className: "achip", textContent: "shell" }) : h("span", { className: "achip", textContent: s.kind === "opencode" ? "OpenCode" : s.kind === "codex" ? "Codex" : s.account }),
        n <= 9 ? h("kbd", { textContent: Keys.label(`ctrl ${n}`,app.info.platform), title: Keys.label(`Ctrl+${n} goes to this tab`,app.info.platform) }) : null));
    if(agent && p.alive && p.activity && p.activity!==label) card.append(h("div",{className:"agentActivity",textContent:p.activity,title:p.activity}));
    if(this.manager.pane && agent && p!==this.manager.pane){
      const quick=h("div",{className:"atools quickWorker"});
      quick.append(tools.firstElementChild);
      quick.append(tools.firstElementChild);
      card.querySelector(".arow").insertBefore(quick,tools);
      card.querySelector(".sub").append(tools);
    }
    if (this.studio) card.insertAdjacentHTML("afterbegin", providerMark(s));
    if (open) {
      const rows = [["Doing", p.activity], ["Folder", s.cwd], ["Model", ["claude","opencode"].includes(s.kind) ? s.model || "default" : ""], ["Running for", p.startedAt && p.alive ? dur(p.startedAt) : ""],
        ["Last activity", p.lastActivity ? `${ago(p.lastActivity)} ago` : ""], ["PID", p.pid ? String(p.pid) : ""], ["Exit code", p.exitCode != null ? String(p.exitCode) : ""], ["Session", s.sessionId || ""]].filter(([, v]) => v);
      const ctx = s.kind === "claude" && s.sessionId ? h("div", { className: "ctx" }) : null;
      card.append(h("div", { className: "adetail" }, h("dl", {}, rows.flatMap(([k, v]) => [h("dt", { textContent: k }), h("dd", { textContent: v, title: v })])), ctx,
        h("div", { className: "abtns" },
          h("button", { className: "ghost sm", textContent: "Restart", onclick: () => this.restartPane(p) }),
          h("button", { className: "ghost sm", textContent: "Rename", onclick: () => this.renamePane(p) }),
          h("button", { className: "ghost sm", textContent: "Changes", onclick: () => this.showChanges(p) }),
          s.kind === "claude" && this.accounts.length > 1 ? h("button", { className: "ghost sm", textContent: "Switch account", onclick: (e) => this.paneAccountMenu(p, e.currentTarget) }) : null,
          h("button", { className: "ghost sm", textContent: "Close", onclick: () => this.closePane(p) }))));
      if (ctx) this.renderContext(ctx, p);
    }
    return card;
  },
  sideAgents(el) {
    const all = [...this.panes.values()], live = all.filter((p) => p.alive), needs = all.filter((p) => p.state === "approval" || (p.state === "waiting" && p.done)).length;
    const approvals = all.filter(p => p.state === "approval");
    const jump = () => this.reviewNext();
    const agents = all.filter((p) => ["claude","codex","opencode"].includes(p.spec.kind)), tally = (fn) => agents.filter(fn).length;
    const asks = (p) => p.state === "approval" || (p.state === "waiting" && p.needsInput);
    const fleet = [[tally((p) => ["starting", "running"].includes(p.state) && !["Connected","Finished (estimated)","Error"].includes(p.statusLabel)), "working"], [tally((p) => p.statusLabel === "Connected"), "connected"], [tally(asks), "need you"], [tally((p) => (p.state === "waiting" && !asks(p) && p.finished) || p.statusLabel==="Finished (estimated)"), "finished"],
      [tally((p) => p.state === "waiting" && !asks(p) && !p.finished), "ready"], [tally((p) => p.state === "failed"), "failed"]].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(" · ");
    const history = ibtn("clock", "Recent and recently closed", () => {
      this.showRecent = !this.showRecent;
      this.renderSide();
      $("#recentToggle")?.focus();
      if (this.showRecent) this.refreshHome();
    }, "icon sm");
    history.id = "recentToggle";
    history.setAttribute("aria-pressed", String(!!this.showRecent));
    const head = h("div", { className: "sidehead" },
      h("div", {}, h("h2", { textContent: this.S.classic
        ? `${live.length} agent${live.length === 1 ? "" : "s"} running` : `Agents  ·  ${all.length}` }),
        needs ? h("p", { className:"warnline", textContent:`${needs} waiting for you` }) : null),
      (!this.S.classic || this.showRecent) && approvals.length ? h("button", { className: "review", textContent: `Review ${approvals.length}`, title: "Go to next approval", onclick: jump }) : null,
      h("span", { className: "grow" }),
      history, !this.showRecent && live.length ? ibtn("stop", "Stop all agents", () => this.stopAll(), "icon sm danger-i") : null,
      ibtn("plus", Keys.label("New agent (Ctrl+T)",app.info.platform), () => this.show(null), "icon sm"));
    const groups = this.workspaces.map((w, i) => {
      const ids = Layout.ids(w.tree), cards = ids.map((id) => this.agentCard(this.panes.get(id), i + 1));
      if (ids.length === 1) return h("div", { className: `wsgroup ${w === this.active ? "on" : ""}` }, cards);
      return h("div", { className: `wsgroup multi ${w === this.active ? "on" : ""}` },
        h("button", { className: "wslabel", onpointerdown:e=>this.beginMove(e,w,null), textContent: this.S.classic ? `${this.wsName(w)} · ${ids.length} panes` : `${w.renamed ? w.name : "Workspace " + (i + 1)}  ·  ${ids.length} panes`, title: "Double-click to rename · Right-click to separate", oncontextmenu: e => {
          e.preventDefault();
          this.menu(e.currentTarget, [...this.moveItems(w,null), ["Separate", () => this.separate(w)], ["Rename group", () => this.renameWorkspace(w)]]);
        }, onclick: () => this.show(w), ondblclick: () => this.renameWorkspace(w) }), cards);
    });
    if (!this.showRecent) {
      put(el, head, agents.length > 1 && fleet ? h("p", { className: "fleet", textContent: fleet, role: "status" }) : null, ...(groups.length ? groups : [h("p", { className:"muted empty", textContent:Keys.label("No agents yet. Press + or Ctrl+T to start one.",this.info.platform) })]));
      return;
    }
    const reopen = s => { this.showRecent = false; this.renderSide(); this.resume(s); };
    const closed = this.state.closed.slice(0, 8).map((c) => h("button", { className: "item", title: c.cwd, onclick: () => reopen(c) },
      h("span", { textContent: c.title }), h("span", { className: "muted", textContent: `${c.kind==="opencode"?"OpenCode":c.account} · ${ago(c.at)}` })));
    const recent = (this.sessionList || []).filter(s => !all.some(p => p.spec.sessionId === s.id)).slice(0,12);
    const links = recent.map(s => {
      const b = ibtn("clock", "Resume", () => reopen(s), "recentLink");
      b.append(h("span", {textContent:s.title}));
      b.title = s.cwd;
      return b;
    });
    const section = (name, items) => [h("h2", {className:"recentTitle", textContent:name}),
      ...(items.length ? items : [h("p",{className:"muted empty",textContent:"Nothing here yet."})])];
    put(el, head, ...section("Recent", links), ...section("Recently closed", closed));
  },
  async renderContext(el, p) {
    const c = await hex.context(p.spec.account, p.spec.sessionId);
    if (!c || !el.isConnected) return;
    const max = c.tokens > 200000 || /opus|fable|sonnet-5/.test(c.model) ? 1e6 : 2e5; // shortcut: window size guessed from the model name
    put(el, this.meter("Context", (c.tokens / max) * 100, `${Math.round(c.tokens / 1000)}k of ${max / 1000}k tokens (estimate)`),
      c.used ? h("p", { className: "muted small", title: "Counted from this conversation's saved replies. Subagents are not included.",
        textContent: `Used so far: ${thousands(c.used.input)} in · ${thousands(c.used.cached)} cached · ${thousands(c.used.output)} out` }) : null);
  },

  sideUsage(el) {
    const cards = this.accounts.map((a) => {
      const auth = this.authInfo[a] || {}, u = this.usageInfo[a] || {};
      const last = this.state.usageLog[a]?.at(-1);
      const stale = !!u.error && u.error !== "Not signed in" && !u.expired && auth.loggedIn !== false;
      const meters = [["5-hour", "five", "five_hour"], ["Week", "week", "seven_day"]].map(([label, key, split]) => {
        const saved = stale ? last?.[key] : null;
        const reading = u.error && !stale ? null : u[key];
        const reset = reading?.resets_at || (stale && last?.[key + "Reset"]);
        return this.meter(label, Date.parse(reset)<=Date.now() ? null : reading?.utilization ?? saved, reset && Date.parse(reset) > Date.now() ? resetsIn(reset) : "", reading ? u.split?.[split] : null);
      });
      const at = stale && (u.at || last?.t);
      const retry = u.retryAt > Date.now() ? " · retry in " + Math.ceil((u.retryAt - Date.now()) / 60000) + "m" : "";
      const status = u.error === "HTTP 429" ? "Rate limited" + retry : u.error || (u.at && Date.now()-u.at>=180000 ? "Last read "+ago(u.at)+" ago" : "");
      const week = u.split?.seven_day;
      return h("div", { className: "acard" },
        h("div", { className: "arow" }, h("b", { textContent: a }), a === this.S.account ? h("span", { className: "achip", textContent: "new agents" }) : null, h("span", { className: "grow" }),
          a !== this.S.account ? h("button", { className: "ghost sm", textContent: "Use for new", title: "New agents start on this account", onclick: () => this.setDefaultAccount(a) }) : null),
        auth.error ? h("p", { className: "bad", textContent: auth.error })
          : auth.loggedIn === false ? h("p", { className: "bad", textContent: "Signed out. Open a tab on this account and run /login." })
            : auth.email ? h("p", { className: "muted small", textContent: auth.email }) : null,
        status ? h("p", { className: "usage-status", textContent: status + (at ? " · last reading " + new Date(at).toLocaleString() : "") }) : null,
        ...meters,
        week ? h("p", { className: "muted small", title: "Estimate. This PC's tokens are turned into plan % with the model prices; the rest came from another device, a cloud session or another person. \"For certain\" = the account's use rose while this PC did nothing on it.",
          textContent: week.off ? "Split is off: the plan limits seem to have changed, the rates need measuring again."
            : `${Math.round((week.elsewhere / (week.used || 1)) * 100)}% of this week's use was not from this PC${week.idle >= 1 ? ` (${Math.round(week.idle)} points for certain)` : ""}. This PC: ${(week.tokens / 1e6).toFixed(1)}M tokens.` }) : null);
    });
    const newest = Math.max(0, ...this.accounts.map((a) => this.usageInfo[a]?.at || 0));
    if(!this.studio || this.expandedLower) for(const [key,label] of this.usageChoices()) if(!key.startsWith("claude:"))
      cards.push(h("div",{className:"acard"},h("b",{textContent:label}),...this.readingRows(key)));
    put(el, ...cards, h("div", { className: "arow foot" }, h("span", { className: "muted small", textContent: newest ? `Updated ${ago(newest)} ago` : "",
      title: "Email comes from `claude auth status`. The 5-hour and weekly numbers come from the endpoint Claude's /usage screen reads; it is not a documented API." }), h("span", { className: "grow" }),
    h("button", { className: "ghost sm", textContent: "Refresh", onclick: () => this.refreshUsage(true) }), h("button", { className: "ghost sm", textContent: "+ Account", onclick: () => this.addAccount() })));
  },
  async refreshUsage(force, quiet = false, quick = false) {
    if (force && !quiet) this.toast("Refreshing accounts…");
    if (!quick) this.accounts = await hex.accounts();
    await Promise.all(this.accounts.map(async (a) => {
      const previous = this.usageInfo[a];
      const localOnly = quick && !previous?.shared;
      const [auth, u] = await Promise.all([quick ? this.authInfo[a] || {} : hex.auth(a, force), hex.usage(a, force, localOnly)]);
      if (!u || (quick && this.usageInfo[a] !== previous)) return;
      if (u.error && !u.expired && u.error !== "Not signed in" && previous?.at > (u.at || 0))
        Object.assign(u,{at:previous.at, five:previous.five, week:previous.week});
      for (const key of ["five","week"]) if (Date.parse(u[key]?.resets_at)<=Date.now()) delete u[key];
      this.authInfo[a] = auth; this.usageInfo[a] = { split: this.usageInfo[a]?.split, ...u };
      if (this.state.usageLog[a] && (auth.loggedIn === false || u.expired)) { // worked before, so this is news
        const key = `${a}:${new Date().toDateString()}`;
        if (!this.authWarned.has(key)) { this.authWarned.add(key); new Notification(`Claude account “${a}” needs signing in`, { body: "Open a tab on that account and run /login." }); }
      }
      if (u.at && !u.error) {
        const log = (this.state.usageLog[a] ||= []);
        if (!log.length || log.at(-1).t !== u.at) log.push({ t: u.at, five: u.five?.utilization, week: u.week?.utilization, fiveReset: u.five?.resets_at, weekReset: u.week?.resets_at });
        if (log.length > 200) log.splice(0, log.length - 200);
      }
    }));
    hex.publishUsage(this.accounts.map((a) => {
      const u = this.usageInfo[a] || {};
      const current = w => Date.parse(w?.resets_at)<=Date.now() ? null : w;
      const five=current(u.five), week=current(u.week);
      return { name: a, five: five?.utilization, fiveResets: five?.resets_at, week: week?.utilization, weekResets: week?.resets_at,
        loggedIn: this.authInfo[a]?.loggedIn, error: u.error ? String(u.error) : null };
    }));
    this.changed();
    if (quick) return;
    const known = this.accounts.filter((a) => this.usageInfo[a]?.at && this.usageInfo[a].week);
    const splits = await hex.usageSplit(Object.fromEntries(known.map((a) => {
      const u = this.usageInfo[a];
      return [a, { five_hour: u.five, seven_day: u.week, at: u.at / 1000 }];
    })));
    for (const a of known) this.usageInfo[a].split = splits[a];
    this.changed();
  },

  sideSystem(el) {
    const r = this.res;
    if (!r) { put(el, h("h2", { textContent: "System" }), h("p", { className: "muted", textContent: "Measuring…" })); return; }
    const rows = [...this.panes.values()].filter((p) => p.alive).map((p) => {
      const a = r.agents[p.uid];
      return h("tr", {}, h("td", { textContent: p.spec.title }), h("td", { textContent: a ? bytes(a.mem) : "–" }), h("td", { textContent: a?.cpu != null ? `${a.cpu.toFixed(1)}%` : "…" }), h("td", { textContent: a ? String(a.count) : "–" }));
    });
    put(el, h("h2", { textContent: "System" }),
      r.cpu != null ? this.meter("CPU", r.cpu, "all programs") : h("p", { className: "muted", textContent: "CPU: measuring…" }),
      this.meter("Memory", (r.mem.used / r.mem.total) * 100, `${bytes(r.mem.used)} of ${bytes(r.mem.total)}`),
      h("h2", { textContent: "MONOLITH" }), h("p", { className: "muted", textContent: `${bytes(r.app.mem)} · ${r.app.cpu.toFixed(1)}% CPU · ${r.app.count} processes (window and helpers)` }),
      h("h2", { textContent: `Agents · ${rows.length} running` }),
      rows.length ? h("table", {}, h("thead", {}, h("tr", {}, ["Pane", "RAM", "CPU", "Procs"].map((t) => h("th", { textContent: t })))), h("tbody", {}, rows))
        : h("p", { className: "muted", textContent: "Nothing running." }),
      r.agentsError ? h("p", { className: "bad", textContent: `Per-agent numbers unavailable: ${r.agentsError}` }) : null,
      h("p", { className: "fine", textContent: "Measured every 4 s only while this panel is open. An agent's numbers include everything it started (tools, servers)." }));
  },
  async sampleSystem() {
    if (this.sampling) return;
    this.sampling = true;
    try { this.res = await hex.resources(); } finally { this.sampling = false; }
    this.totals = this.res;
    if (this.state.lower === "system") this.renderSide();
  },
  pollSystem() {
    if (this.S.sidebar && !document.hidden) {
      if (this.studio && !this.expandedLower) {
        hex.resources(true).then(r => { this.totals = r; this.renderTotals(); });
      } else if (this.state.lower === "system") this.sampleSystem();
    }
    setTimeout(() => this.pollSystem(), 4000);
  },

  async stopAll() {
    const live = [...this.panes.values()].filter((p) => p.alive);
    if (!live.length) return this.toast("Nothing is running");
    if (!(await this.confirm("Stop every agent?", `${live.length} running pane${live.length > 1 ? "s" : ""} will stop right away, including any tool Claude is running. Conversations are kept and can be resumed.`, "Stop all", true))) return;
    this.manager.pause();
    await hex.killAll();
    this.toast("All agents stopped");
  },

  // ================================================================ home
  updateProvider() {
    const oc = $("#provider").value === "opencode";
    $("#ocOptions").hidden=!oc;
    $("#filter").placeholder=oc?"Search recent OpenCode chats":"Search recent Claude chats";
    if(oc && $("#ocModel").length===1) hex.openCode("models",this.dir).then(models=>{
      const select=$("#ocModel");
      if(select.length===1) for(const model of models)
        select.add(new Option(model+(/-free$/.test(model)?" · Free":""),model));
    });
    const codex = $("#provider").value === "codex", deepseek = $("#provider").value === "deepseek";
    for (const id of ["account", "model", "effort"]) $("#" + id).hidden = oc || codex || deepseek;
    $("#history").hidden = codex;
    $("#codexAccount").hidden = !codex;
    const count = +$("#count").value;
    $("#go").textContent = count > 1 ? "Start " + count + " agents" : oc ? "Start OpenCode" : codex ? "Start Codex" : deepseek ? "Start DeepSeek" : "Start Claude";
    $("#contBtn").textContent = codex ? "Resume Codex…" : "Continue last";
    $("#access").hidden = !codex;
    $("#access").textContent = this.S.codexFullAccess ? "Full Access · No approvals or sandbox. Change in Settings." : "Using Codex CLI permissions";
  },
  homeAccount() { return $("#provider").value === "deepseek" ? "deepseek" : $("#account").value; },
  launchSpec(kind = $("#provider").value) {
    if (kind === "opencode") return {kind,cwd:this.dir,model:$("#provider").value===kind ? $("#ocModel").value : ""};
    if (kind === "deepseek") return { kind: "claude", cwd: this.dir, account: "deepseek", codexAccount: $("#codexAccount").value, model: "", effort: "" }; // its settings.json picks the model
    return { kind, cwd: this.dir, account: $("#account").value, codexAccount: $("#codexAccount").value, model: $("#model").value, effort: $("#effort").value };
  },
  setDir(d) { this.dir = d; $("#dir").textContent = d; this.apply({ cwd: d, recentDirs: [d, ...this.S.recentDirs.filter((x) => x !== d)].slice(0, 8) }); this.refreshChips(); },
  refreshChips() {
    $("#recentDirs").replaceChildren(...this.S.recentDirs.map((d) => h("button", { type: "button", textContent: shortPath(d, this.info.home), title: d, onclick: () => this.setDir(d) })));
  },
  async refreshHome() {
    const acct = this.homeAccount();
    const kind=$("#provider").value;
    const sessions = kind==="opencode" ? await hex.openCode("sessions",this.dir) : await hex.sessions(acct);
    if(kind!==$("#provider").value)return;
    if (this.homeAccount() !== acct) return;
    this.sessionList = sessions.map((s) => ({ ...s, account: acct }));
    this.renderHistory();
    this.renderSideSoon();
    this.refreshChips();
  },
  renderHistory() {
    const q = $("#filter").value.toLowerCase();
    const rows = (this.sessionList || []).filter((s) => (s.title + s.cwd).toLowerCase().includes(q)).slice(0, 12);
    $("#sessions").replaceChildren(...rows.map((s) => h("li", {}, h("button", { type: "button", title: s.cwd, onclick: () => this.resume(s) },
      h("span", { textContent: s.title }), h("span", { textContent: `${shortPath(s.cwd, this.info.home)} · ${ago(s.mtime)}` })))));
    if (!rows.length) $("#sessions").append(h("li", { className: "hints", textContent: q ? "Nothing matches." : "No past sessions yet." }));
  },
  resume(s) {
    const id = s.sessionId || s.id;
    const dupe = [...this.panes.values()].find((p) => p.spec.sessionId === id);
    if (dupe) { this.focusPane(dupe); if (!dupe.alive) dupe.start({manualResume:true}); return; } // one pane per conversation
    const title = this.state.names[id] || s.title || "";
    if(s.kind==="opencode")return this.open([{...s,sessionId:id,title}],{manualResume:true});
    this.open([{ kind: "claude", cwd: s.cwd, account: s.account || this.S.account, model: s.model ?? (s.account === "deepseek" ? "" : $("#model").value), effort: s.effort ?? (s.account === "deepseek" ? "" : $("#effort").value), sessionId: id, title, renamed: !!(s.renamed || this.state.names[id]) }], {manualResume:true});
  },
  fillAccounts() {
    const sel = $("#account");
    sel.replaceChildren(...this.accounts.map((a) => h("option", { value: a, textContent: `account: ${a}` })));
    sel.value = this.accounts.includes(this.S.account) ? this.S.account : "main";
    const codex = $("#codexAccount");
    codex.replaceChildren(...this.codexAccounts.map((a) => h("option", { value: a, textContent: `account: ${a}` })));
    codex.value = this.codexAccounts.includes(this.S.codexAccount) ? this.S.codexAccount : "main";
  },

  // ================================================================ palette
  commands() {
    const p = this.focus, c = [];
    const add = (name, run, key = "", group = "") => c.push({ name, run, key:Keys.label(key,this.info.platform), group });
    add("New agent (home)", () => this.show(null), "ctrl+t");
    if(this.info.openCode) {
      add("New OpenCode agent",()=>this.open([{kind:"opencode",cwd:p?.spec.cwd||this.dir}]));
      if(p) for(const [label,d] of [["right","h"],["down","v"]])add("Split "+label+" (new OpenCode agent)",()=>this.split(p,d,"opencode"));
    }
    add("New Codex agent", () => this.open([{ ...this.launchSpec("codex"), cwd: p?.spec.cwd || this.dir }]));
    if (this.info.deepseek) add("New DeepSeek agent", () => this.open([{ ...this.launchSpec("deepseek"), cwd: p?.spec.cwd || this.dir }]));
    add("New Claude agent", () => this.open([{ ...this.launchSpec("claude"), cwd: p?.spec.cwd || this.dir, account: (p && !isDeepseek(p.spec) && p.spec.account) || this.S.account }]));
    if (p) {
      if (this.studio && ["claude","codex","opencode"].includes(p.spec.kind))
        add(p.el.querySelector(".composerToggle").title, () => p.toggleComposer());
      add("Split right (new Claude agent)", () => this.split(p, "h", "claude"), "alt+shift+=");
      add("Split down (new Claude agent)", () => this.split(p, "v", "claude"), "alt+shift+-");
      add("Split right (new Codex agent)", () => this.split(p, "h", "codex"));
      add("Split down (new Codex agent)", () => this.split(p, "v", "codex"));
      add("Split right: " + this.info.shell, () => this.split(p, "h", "shell"));
      add("Split down: " + this.info.shell, () => this.split(p, "v", "shell"));
      add(this.active?.max ? "Restore layout" : "Maximize pane", () => this.toggleMax(p), "ctrl+shift+m");
      add("Restart session", () => this.restartPane(p));
      add(p.alive ? "Stop agent" : "Start agent", () => (p.alive ? p.stop() : p.start()));
      add("Rename pane", () => this.renamePane(p));
      if (p.spec.kind === "claude") for (const a of this.accounts.filter((x) => x !== p.spec.account)) add(`Move this pane to account “${a}”`, () => this.switchPaneAccount(p, a), "", "account switch");
      add("Close pane", () => this.closePane(p), "ctrl+shift+w");
      add("Copy selection", () => p.copy(), "ctrl+shift+c");
      add("Copy screen text", () => { hex.clipWrite(p.screenText()); this.toast("Copied the screen"); });
      add("Clear terminal", () => (p.spec.kind === "claude" ? hex.write(p.uid, "\x0c") : p.term.clear()));
      if (Layout.ids(this.wsOf(p).tree).length > 1) add("Separate split agents", () => this.separate(this.wsOf(p)));
      if (p.chat) add(p.chat.visible ? "Switch to Terminal" : "Switch to Chat", () => p.chat.show(!p.chat.visible), "ctrl+shift+j");
      add("Find in pane", () => p.openFind(), "ctrl+shift+f");
      add("Show changes (git diff)", () => this.showChanges(p));
      add("Open working folder", () => hex.openDir(p.spec.cwd));
      add("Copy working folder path", () => { hex.clipWrite(p.spec.cwd); this.toast("Path copied"); });
      if (p.spec.kind === "claude" && p.alive) for (const cmd of ["/compact", "/clear", "/model", "/usage", "/resume"]) add(`Claude: ${cmd}`, () => { hex.write(p.uid, cmd + "\r"); p.term.focus(); });
    }
    [1, 2, 3, 4].forEach((n) => add(`Layout: ${["Single", "Dual", "Triple", "Quad"][n - 1]}`, () => this.applyPreset(n), `${n} pane${n > 1 ? "s" : ""}`, "workspace"));
    add("Layout: save current as…", () => this.saveLayout(), "", "workspace");
    for (const l of this.state.layouts) add(`Layout: open “${l.name}”`, () => this.loadLayout(l), `${l.panes.length} panes`, "workspace custom");
    for (const a of this.accounts) add(`Switch account: “${a}” for new agents`, () => this.setDefaultAccount(a), a === this.S.account ? "current" : "", "account");
    if (this.codexAccounts.length > 1) for (const a of this.codexAccounts) add(`Switch Codex account: “${a}” for new agents`, () => this.setDefaultAccount(a, "codex"), a === this.S.codexAccount ? "current" : "", "account");
    add("Add Claude account…", () => this.addAccount(), "", "account");
    add("Add Codex account…", () => this.addAccount("codex"), "", "account");
    add("Manage accounts…", () => this.openSettings("Accounts"), "", "account setup sign in login");
    for (const s of (this.sessionList || []).slice(0, 25)) add(`Resume: ${s.title}`, () => this.resume(s), shortPath(s.cwd, this.info.home), "session search");
    this.workspaces.forEach((w, i) => add(`Go to tab: ${this.wsName(w)}`, () => this.show(w), i < 9 ? Keys.label(`ctrl+${i + 1}`,app.info.platform) : ""));
    for (const [t, label] of [["usage", "Usage"], ["system", "System monitor"]]) add(`Show ${label}`, () => this.setLower(t), "", "panel");
    add("Refresh usage", () => this.refreshUsage(true));
    if (this.voice()) add("Dictate with "+this.voice(), () => this.wispr());
    add("Stop all agents…", () => this.stopAll(), "", "emergency");
    add("Toggle side panel", () => this.apply({ sidebar: !this.S.sidebar }), "ctrl+b");
    add("Settings", () => this.openSettings(), "ctrl+,");
    add("Keyboard shortcuts", () => this.showKeys());
    return c;
  },
  openPalette() { $("#cmd").value = ""; this.sel = 0; this.renderCommands(); $("#palette").showModal(); },
  renderCommands() {
    const words = $("#cmd").value.toLowerCase().split(" ").filter(Boolean);
    this.shown = this.commands().filter((c) => words.every((w) => `${c.name} ${c.group}`.toLowerCase().includes(w))).slice(0, 80);
    this.sel = Math.max(0, Math.min(this.sel, this.shown.length - 1));
    $("#cmds").replaceChildren(...this.shown.map((c, i) => h("li", { role: "option", id: `cmd${i}`, ariaSelected: String(i === this.sel), onclick: () => this.runCommand(i) },
      h("span", { textContent: c.name }), h("small", { textContent: c.key || "" }))));
    $("#cmd").setAttribute("aria-activedescendant", `cmd${this.sel}`);
    $("#cmds").children[this.sel]?.scrollIntoView({ block: "nearest" });
  },
  runCommand(i) { const c = this.shown[i]; $("#palette").close(); c?.run(); },

  showKeys() {
    const keys = [["ctrl+k", "commands"], ["ctrl+shift+j", "chat / terminal"], ["ctrl+t", "new tab"], ["ctrl+1…9", "go to tab"], ["ctrl+tab", "next tab"], ["alt+shift+=", "split right"], ["alt+shift+-", "split down"],
      ["ctrl+alt+arrows", "move between panes"], ["ctrl+shift+m", "maximize pane"], ["ctrl+shift+w", "close pane"], ["ctrl+shift+f", "find in pane"], ["ctrl+b", "side panel"],
      ["ctrl+ +/-/0", "text size"], ["shift+enter", "new line"], ["ctrl+v", "paste text or image"], ["ctrl+c", "copy (when text is selected)"],
      ["shift+drag", "select text while Claude has the mouse"], ["right-click", "copy selection, or paste"]];
    this.modal("Keyboard shortcuts", h("dl", { className: "keys" }, keys.flatMap(([k, v]) => [h("dt", { textContent: Keys.label(k,this.info.platform) }), h("dd", { textContent: v })])), [{ label: "Close", value: "x", kind: "primary", focus: true }]);
  },

  // ================================================================ keys
  shortcut(e) {
    const k = e.key.toLowerCase(), c = Keys.primary(e,this.info.platform), s = e.shiftKey, a = e.altKey, p = this.focus;
    if (c && !a && !s && k === "k") return () => this.openPalette();
    if (c && s && k === "j" && p?.chat) return () => p.chat.show(!p.chat.visible);
    if (c && s && k === "p") return () => this.openPalette();
    if (c && !s && !a && k === "t") return () => this.show(null);
    if (c && s && k === "w") return p && (() => this.closePane(p));
    if (c && !s && !a && k === "b") return () => this.apply({ sidebar: !this.S.sidebar });
    if (c && !a && k === ",") return () => this.openSettings();
    const mac=this.info.platform==="darwin";
    if(c && this.workspaces.length && (mac ? s && ["BracketLeft","BracketRight"].includes(e.code) : k==="tab")){
      const step=(mac?e.code==="BracketLeft":s)?-1:1;
      return ()=>this.show(this.workspaces[(this.workspaces.indexOf(this.active)+step+this.workspaces.length)%this.workspaces.length]);
    }
    if (c && !a && !s && /^[1-9]$/.test(k)) return this.workspaces[k - 1] && (() => this.show(this.workspaces[k - 1]));
    if (a && s && !c && (e.code === "Equal" || e.code === "NumpadAdd")) return p && (() => this.split(p, "h"));
    if (a && s && !c && (e.code === "Minus" || e.code === "NumpadSubtract")) return p && (() => this.split(p, "v"));
    if (c && a && k.startsWith("arrow")) return () => this.moveFocus(k.slice(5));
    if (c && s && !a && k === "m") return p && (() => this.toggleMax(p));
    if (c && !s && !a && (k === "=" || k === "+")) return () => this.apply({ fontSize: Math.min(28, this.S.fontSize + 1) });
    if (c && !s && !a && k === "-") return () => this.apply({ fontSize: Math.max(9, this.S.fontSize - 1) });
    if (c && !s && !a && k === "0") return () => this.apply({ fontSize: 14 });
  },

  // ================================================================ settings
  async apply(patch) {
    Object.assign(this.S, patch);
    const S = this.S, root = document.documentElement.style;
    root.setProperty("--accent", this.accent());
    root.setProperty("--you", S.userColor);
    root.setProperty("--codex", S.codexColor);
    root.setProperty("--ok", S.successColor);
    root.setProperty("--warn", S.warningColor);
    root.setProperty("--bad", S.errorColor);
    root.setProperty("--chat-size", Math.max(11, Math.min(28, S.chatSize)) + "px");
    root.setProperty("--chat-font", S.chatMono ? "var(--mono)" : "var(--ui)");
    root.setProperty("--mono", JSON.stringify(S.fontFamily) + ", Consolas, monospace");
    root.setProperty("--text", S.fgColor);
    root.setProperty("--bg", S.bgColor);
    root.setProperty("--panel", S.panelColor);
    root.setProperty("--side-w", `${S.sideWidth}px`);
    root.setProperty("--side-split", S.sideSplit);
    document.body.classList.toggle("side-left", S.sideLeft);
    document.body.classList.toggle("claudeStyle", S.claudeStyle);
    document.body.classList.toggle("classic", S.classic);
    document.body.classList.toggle("studio", this.studio);
    document.body.classList.toggle("quiet-headers", S.quietHeaders && !S.classic);
    document.body.classList.toggle("no-motion", !S.animations);
    if ("classic" in patch || "studio" in patch) for (const p of this.panes.values()) {
      p.updateComposer();
      p.chat?.live(p.chat.expanded);
      p.paint();
    }
    $("#side").hidden = !S.sidebar;
    const revision = this.settingsRevision = (this.settingsRevision || 0) + 1;
    const saved = await hex.settings(S);
    if (revision !== this.settingsRevision) return;
    this.S = saved;
    if("dictation" in patch)document.querySelectorAll("#wisprBtn,.dictate").forEach(b=>this.voiceButton(b));
    const switched = document.body.classList.contains("has-background") !== this.hasBackdrop;
    this.applyBackground();
    if (switched || ["claudeTerminal", ...Object.keys(TerminalColors.defaults), "claudeStyle", "colorOutput", "matchColors", "userColor", "lineHeight", "codexColor", "successColor", "warningColor", "errorColor", "theme", "accentColor", "fontSize", "fontFamily", "fgColor", "bgColor"].some((k) => k in patch)) {
      for (const p of this.panes.values()) p.applySettings();
    }
    this.renderBar();
    if (["sidebar","sideLeft","sideWidth","classic","studio","account","uiScale"].some(k => k in patch)) {
      this.alignHeader();
      this.renderSideSoon();
      requestAnimationFrame(() => this.active?.el.querySelectorAll(".pane").forEach(el => this.panes.get(el.dataset.uid)?.fitSoon()));
    }
  },
  accent() { return this.S.accentColor || THEMES[this.S.theme] || THEMES.peach; },
  get glassActive() { return this.info.desktopGlass && this.S.desktopGlass; },
  get hasBackdrop() { return this.S.videoOn || this.glassActive; },
  backgroundFile() {
    return this.S.backgroundType === "image" ? this.S.backgroundImage : this.S.video;
  },
  styleBackground({videoDim, videoBlur, terminalTransparency, surfaceTransparency}) {
    const style = document.documentElement.style;
    style.setProperty("--media-opacity", Math.min(1, 1 - videoDim / 100));
    style.setProperty("--media-gain", Math.max(1, 1 - videoDim / 100));
    style.setProperty("--media-blur", videoBlur + "px");
    style.setProperty("--terminal-clear", terminalTransparency + "%");
    style.setProperty("--surface-clear", surfaceTransparency + "%");
  },
  applyBackground() {
    const {videoOn:on, backgroundType:kind} = this.S;
    document.body.classList.toggle("has-background", this.hasBackdrop);
    document.documentElement.classList.toggle("desktop-glass", this.glassActive);
    this.styleBackground(this.S);
    const video = $("#bgvideo"), image = $("#bgimage");
    video.hidden = !on || kind !== "video";
    image.hidden = !on || kind === "video";
    if (video.hidden && video.hasAttribute("src")) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    if (image.hidden) image.removeAttribute("src");
    if (!on) return;
    const media = kind === "video" ? video : image;
    const url = kind === "landscape" ? "landscape.svg" :
      "file:///" + this.backgroundFile().replace(/\\/g,"/").split("/").map(encodeURIComponent).join("/").replace(/^([A-Za-z])%3A/,"$1:");
    if (media.getAttribute("src") === url) return;
    const failed = media.onerror = () => {
      if (media.hidden || media.getAttribute("src") !== url) return;
      this.toast("Cannot load this " + kind + ". Choose a different file in Background.", "bad");
      this.apply({videoOn:false}).then(() => this.settingsUi());
    };
    media.src = url;
    if (media === video) video.play().catch(e => { if (e.name !== "AbortError") failed(); });
  },
  async chooseBackground(kind, replace = false) {
    if (kind === "off") await this.apply({videoOn:false});
    else if (kind === "landscape") await this.apply({videoOn:true, backgroundType:kind});
    else {
      const key = kind === "image" ? "backgroundImage" : "video";
      const file = replace || !this.S[key] ? await hex.pickBackground(kind) : this.S[key];
      if (!file) return;
      await this.apply({backgroundType:kind, [key]:file, videoOn:true});
      if (!this.S.videoOn) {
        if (!replace) return this.chooseBackground(kind, true);
        this.toast("File unavailable. Choose another background.", "bad");
      }
    }
    this.settingsUi();
  },
  openSettings(page) {
    const f = $("#settings form");
    for (const i of f.elements) if (i.name) i.type === "checkbox" ? (i.checked = this.S[i.name]) : (i.value = i.name === "accentColor" ? this.accent() : this.S[i.name]);
    $("#brightness").value = 100 - this.S.videoDim;
    this.settingsUi();
    if (page) [...$("#pages").children].find((b) => b.textContent === page).click();
    $("#settings").showModal();
  },
  settingsUi() {
    const f = $("#settings form");
    const mode = f.elements.claudeTerminal.value;
    $("#terminalEditor").hidden = mode !== "custom";
    $("#legacyOptions").hidden = mode !== "legacy";
    $("#terminalHelp").textContent = {
      native: "Claude chooses its own theme. MONOLITH adds no text highlights.",
      legacy: "Use the previous colours and highlights from Look and Views.",
      custom: "Edit the 16 standard terminal colours, text and cursor. Explicit RGB colours stay intact."
    }[mode] + " Open a new Claude pane for the full theme change.";
    if (mode === "custom") {
      const sample = $("#terminalSample");
      sample.style.backgroundColor = f.elements.bgColor.value;
      for (const span of sample.children) {
        const color = f.elements[TerminalColors.field(span.dataset.key)].value;
        span.style.color = color;
      }
      for (const input of $("#terminalSwatches").querySelectorAll("input")) {
        input.title = input.parentElement.textContent + " " + input.value;
      }
    }
    const count = this.state.resumeTrust.length;
    $("#trustCount").textContent = count ? "Remembered Claude trust choices · " + count : "Use “Trust and remember” at a Claude folder prompt on Resume.";
    $("#forgetTrust").hidden = !count;
    const source = this.S.videoOn ? this.S.backgroundType : "off";
    for (const b of f.querySelectorAll("[data-source]")) b.setAttribute("aria-pressed", String(source === b.dataset.source));
    $("#backgroundFile").hidden = source === "off" || source === "landscape";
    $("#glassOption").hidden = this.info.platform !== "win32";
    const glass = f.elements.desktopGlass.checked;
    $("#glassHint").textContent = glass ? (this.info.desktopGlass ? "Desktop mode is active." : "Takes effect next launch.") +
      " Use Fit instead of edge resizing. Select Off above for a clear view of your desktop." :
      this.info.desktopGlass ? "Normal window resizing returns next launch." : "";
    const file = this.backgroundFile();
    $("#backgroundName").textContent = file.split(/[\\/]/).pop();
    $("#backgroundName").title = file;
    $("#backgroundHint").textContent = source === "off" && !glass ? "Choose the built-in landscape, your own image or a muted video."
      : "Brightness and blur affect wallpaper only. Text, code and icons stay solid.";
    for (const o of f.querySelectorAll("output")) {
      const field = o.dataset.for;
      o.textContent = (field === "brightness" ? $("#brightness") : f.elements[field]).value + (field === "videoBlur" ? " px" : "%");
    }
  },
  // Settings apply live while the dialog is open.
  readSettings() {
    const patch = {videoDim:100 - Number($("#brightness").value)};
    for (const i of $("#settings form").elements) if (i.name) patch[i.name] = i.type === "checkbox" ? i.checked : i.type === "number" || i.type === "range" || i.name === "uiScale" ? +i.value : i.value;
    if (patch.accentColor.toLowerCase() === THEMES[patch.theme]) patch.accentColor = "";
    return Object.fromEntries(Object.entries(patch).filter(([k,v]) => this.S[k] !== v));
  },
};

// ================================================================ wiring
app.manager = new MonolithManager(app);
hex.onData((id, d) => app.panes.get(id)?.write(d));
function openFromNotch(a) {
  return app.open([{ ...app.launchSpec("claude"), title: "Claude " + (app.panes.size + 1), account: app.accounts.includes(a) ? a : app.S.account }]);
}
hex.onOpenAgent(openFromNotch);
window.addEventListener("focus", () => {
  if (app.focus?.done) { app.focus.done = false; app.renderSideSoon(); }
});
hex.onFocusSession((session) => { const p = [...app.panes.values()].find((x) => x.spec.sessionId === session); if (p) app.focusPane(p); });
hex.onExit((id, code, killed) => { const p = app.panes.get(id); if (p) { p.exited(code, killed); app.manager.exit(p,killed); app.changed(); if (p.spec.kind === "login") app.loginExited(id, code, killed); } else if (id === app.setupPane) app.loginExited(id, code, true); });
hex.onAgent((id,e)=>{const p=app.panes.get(id); if(p){p.event(e); app.manager.event(p,e);} });
hex.onCloseRequest(async (running) => {
  if (running && !(await app.confirm("Quit MONOLITH?", `${running} running pane${running > 1 ? "s" : ""} will stop. Claude conversations are saved, and your tabs and layout come back next time.`, "Quit", true))) return;
  await app.save();
  hex.quit();
});
addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]") || $("#menu")) return;
  const run = app.shortcut(e);
  if (run) { e.preventDefault(); run(); }
});

(async () => {
  const info = (app.info = await hex.init());
  app.S = info.settings;
  Keys.controls(document,info.platform);
  app.accounts = info.accounts;
  if (app.S.account === "deepseek") app.S.account = "main"; // it was a Claude account before
  $("#ocInstall").hidden=info.openCode;
  if(info.openCode) $("#provider").add(new Option("OpenCode","opencode"));
  else if(app.S.provider==="opencode")app.S.provider="claude";
  if (info.deepseek) $("#provider").append(h("option", { value: "deepseek", textContent: "DeepSeek" }));
  app.codexAccounts = info.codexAccounts;
  app.dir = app.S.cwd;
  if (info.desktopGlass) {
    const buttons = h("div", {id:"captionButtons"});
    for (const [action, symbol, label] of [["minimize","minimize","Minimize"],["fit","fit","Fit or restore"],["close","x","Close"]])
      buttons.append(ibtn(symbol, label, () => hex.glassControl(action), "glassControl"));
    $("#bar").append(buttons);
  }


  for (const [id, ic, label] of [["more", "more", "Workspace menu"], ["paletteBtn", "cmd", "Commands"], ["layoutBtn", "grid", "Layouts"], ["sideBtn", "side", "Side panel"], ["setBtn", "gear", "Settings"], ["wisprBtn", "mic", "Dictate with Wispr Flow"]])
    $("#" + id).innerHTML = icon(ic, label);
  $("#acctBtn").insertAdjacentHTML("afterbegin", icon("user"));
  $("#newTab").insertAdjacentHTML("afterbegin", icon("plus"));
  app.voiceButton($("#wisprBtn"));
  $("#voiceSettings").hidden=!["win32","darwin"].includes(info.platform);
  $("#voiceHelp").textContent=(info.platform==="win32"?
    "Windows voice typing (Win + H) sends audio to Microsoft. Enable Online speech recognition in Windows Settings → Privacy & security → Speech if needed.":
    "The mic focuses the message box. Use your configured Wispr or Apple Dictation shortcut. Enable Dictation under System Settings → Keyboard.")+
    (info.wispr?"":" Wispr Flow was not detected. Automatic uses system dictation.");
  $("#shellBtn").textContent = info.shell;
  $("#newTab").onclick = () => app.show(null);
  $("#paletteBtn").onclick = () => app.openPalette();
  $("#sideBtn").onclick = () => app.apply({ sidebar: !app.S.sidebar });
  $("#setBtn").onclick = () => app.openSettings();
  $("#attention").innerHTML = icon("shield") + "<span></span> →";
  $("#attention").onclick = () => app.reviewNext();
  $("#studioSettings").insertAdjacentHTML("afterbegin", icon("sliders"));
  $("#studioSettings").onclick = () => app.openSettings();
  const newAgent = ibtn("plus", Keys.label("New agent (Ctrl+T)",app.info.platform), () => app.show(null), "primary");
  newAgent.append("New agent");
  const search = ibtn("search", "Commands and sessions", () => app.openPalette(), "findAgent");
  search.append("Search", h("kbd",{textContent:Keys.label("Ctrl K",app.info.platform)}));
  $("#studioNav").append(newAgent, search);
  for (const [count, glyph, title, action] of [
    [1, "single", "Focus pane / restore split", () => app.toggleMax(app.focus)],
    [2, "splitR", "Split right", e => app.splitPicker(app.focus, "h", e.currentTarget)],
    [4, "grid", "Four equal panes", e => app.quad(app.focus, e.currentTarget)]
  ]) {
    const b = ibtn(glyph, title, action);
    b.dataset.count = count;
    $("#arrange").append(b);
  }
  $("#usageChoice").onclick=e=>app.menu(e.currentTarget,[["follow","Follow selected agent"],...app.usageChoices()]
    .map(([key,label])=>[label,()=>app.apply({usageChoice:key}).then(()=>app.renderSide()),app.S.usageChoice===key]));
  $("#usageLink").onclick = () => app.setLower("usage");
  $("#systemLink").onclick = () => app.setLower("system");
  $("#wisprBtn").onclick = () => app.wispr();
  $("#acctBtn").onclick = (e) => app.accountMenu(e.currentTarget);
  $("#more").onclick = (e) => app.menu(e.currentTarget, [
    ...(app.studio ? [
      [Keys.label("New agent     Ctrl+T",app.info.platform), () => app.show(null)],
      ["Claude account · " + app.S.account, () => app.accountMenu($("#more"))],
      ...(app.voice() ? [["Dictate with "+app.voice(), () => app.wispr()]] : []),
      ...(app.focus ? [["Split right…", () => app.splitPicker(app.focus, "h", $("#more"))],
        ["Four equal panes…", () => app.quad(app.focus, $("#more"))]] : [])
    ] : []),
    [Keys.label("Commands     Ctrl+K",app.info.platform), () => app.openPalette()],
    ["Layouts…", () => layouts(e.target.closest("button"))],
    [app.S.sidebar ? Keys.label("Hide sidebar     Ctrl+B",app.info.platform) : Keys.label("Show sidebar     Ctrl+B",app.info.platform), () => app.apply({ sidebar: !app.S.sidebar })],
    ["Keyboard shortcuts", () => app.showKeys()],
    [Keys.label("Settings     Ctrl+,",app.info.platform), () => app.openSettings()],
  ]);
  $("#layoutBtn").onclick = (e) => layouts(e.currentTarget);
  const layouts = (anchor) => app.menu(anchor, [
    ...[1, 2, 3, 4].map((n) => [`${["Single", "Dual", "Triple", "Quad"][n - 1]} · ${n} pane${n > 1 ? "s" : ""}`, () => app.applyPreset(n)]),
    ...app.state.layouts.map((l) => [`Open “${l.name}”`, () => app.loadLayout(l)]),
    ["Save current layout…", () => app.saveLayout()]]);
  for (const [t, label] of [["usage", "Usage"], ["system", "System"]]) {
    $("#lowerTabs").append(h("button", { type: "button", role: "tab", textContent: label, dataset: { lower: t }, onclick: () => app.setLower(t) }));
  }
  $("#lowerTabs").append(ibtn("x", "Return to overview", () => {
    app.expandedLower = false;
    app.renderSide();
    $("#usageLink").focus();
  }, "studio-only icon sm"));
  app.wireSide();

  const fill = (id, list, value) => { $(id).append(...list.map(([v, t]) => h("option", { value: v, textContent: t }))); $(id).value = value; };
  app.fillAccounts();
  fill("#model", [["", "model: default"], ["opus", "opus"], ["sonnet", "sonnet"], ["haiku", "haiku"], ["fable", "fable"]], app.S.model);
  fill("#effort", [["", "effort: default"], ["low", "low"], ["medium", "medium"], ["high", "high"], ["xhigh", "xhigh"], ["max", "max"]], app.S.effort);
  $("#account").onchange = (e) => app.setDefaultAccount(e.target.value);
  $("#codexAccount").onchange = (e) => app.setDefaultAccount(e.target.value, "codex");
  $("#setup").addEventListener("close", () => app.finishSetup());
  $("#notchOption").hidden = !info.hexnotch;
  for (const box of document.querySelectorAll(".autostart")) {
    box.closest("label").hidden = !info.canAutostart;
    box.onchange = async () => { const on = await hex.autostart(box.checked); for (const b of document.querySelectorAll(".autostart")) b.checked = on; };
  }
  hex.autostart().then((on) => { for (const b of document.querySelectorAll(".autostart")) b.checked = on; });
  for (const k of ["model", "effort"]) $("#" + k).onchange = (e) => app.apply({ [k]: e.target.value });
  $("#dir").textContent = app.dir;
  $("#version").textContent = `MONOLITH ${info.version}`;
  $("#options").onclick = () => {
    const open = $("#advanced").hidden;
    $("#advanced").hidden = !open;
    $("#options").setAttribute("aria-expanded", String(open));
    $("#options").textContent = open ? "Less" : "Options";
  };
  $("#count").onchange = () => app.updateProvider();
  $("#provider").value = app.S.provider === "deepseek" && !info.deepseek ? "claude" : app.S.provider;
  $("#provider").onchange = (e) => { app.updateProvider(); app.apply({ provider: e.target.value }); app.refreshHome(); };
  app.updateProvider();
  $("#launch").onsubmit = async (e) => {
    e.preventDefault();
    const n = +$("#count").value || 1, worktree = $("#worktree").checked;
    $("#go").disabled = true; // copying a big project takes a moment; no second start meanwhile
    try { await app.open(Array.from({ length: n }, () => ({ ...app.launchSpec(), ...(worktree && { worktree }) }))); } finally { $("#go").disabled = false; }
  };
  $("#contBtn").onclick = () => app.open([{ ...app.launchSpec(), continue: true }]);
  $("#shellBtn").onclick = () => app.open([{ kind: "shell", cwd: app.dir, account: app.S.account }]);
  $("#dir").onclick = async () => { const d = await hex.pickDir(); if (d) app.setDir(d); };
  $("#filter").oninput = () => app.renderHistory();
  logo();

  $("#cmd").oninput = () => { app.sel = 0; app.renderCommands(); };
  $("#cmd").onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); app.sel += e.key === "ArrowDown" ? 1 : -1; app.renderCommands(); }
    if (e.key === "Enter") { e.preventDefault(); app.runCommand(app.sel); }
  };
  $("#palette").addEventListener("close", () => app.focus?.focusInput());
  const setForm = $("#settings form");
  const labels = {foreground:"Text", cursor:"Cursor", brightBlack:"Grey"};
  for (const key of TerminalColors.keys) {
    const label = labels[key] || key.replace(/^bright/, "Light ").replace(/^./, ch => ch.toUpperCase());
    $("#terminalSwatches").append(h("label", {}, h("input", {type:"color", name:TerminalColors.field(key)}), label));
  }
  for (const [key, text] of [["foreground","Build"],["green","✓ Passed"],["yellow","Warning"],["red","Error"],["blue","src/app.js"],["cursor","▌"]]) {
    $("#terminalSample").append(h("span", {dataset:{key}, textContent:text}));
  }
  const sections = [...setForm.querySelectorAll("fieldset")];
  const pages = ["Look", "Views", "Background", "Panel & alerts", "Accounts", "Behaviour"].map((textContent, index) =>
    h("button", { type: "button", textContent, onclick: () => {
      sections.forEach((section, i) => {
        section.hidden = i !== index;
        pages[i].setAttribute("aria-pressed", String(i === index));
      });
      $("#resetLook").hidden = index !== 0;
      if (textContent === "Accounts") { app.renderAccounts(); app.checkAccounts(); }
      const help = [
        "Your custom palette stays saved when you switch styles.",
        "", "", "Classic keeps controls visible. Your system's reduced motion setting takes priority.",
        "Sign-in runs in the official Claude and Codex tools. MONOLITH never sees your password.",
        "Permission changes apply when starting or restarting a pane."
      ][index];
      $("#settingsHelp").hidden = !help;
      $("#settingsHelp").textContent = help;
      $("#settings").scrollTop = 0;
    } }));
  $("#pages").append(...pages);
  pages[0].click();
  setForm.addEventListener("input", (e) => {
    if (e.target.name === "theme") setForm.elements.accentColor.value = THEMES[e.target.value];
    app.settingsUi();
    if (e.target.type === "range") {
      app.styleBackground({...app.S,...app.readSettings()});
      return;
    }
    app.apply(app.readSettings()); app.updateProvider();
  });
  setForm.addEventListener("change", e => {
    if (e.target.type === "range") app.apply(app.readSettings());
  });
  setForm.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.clear === "accentColor") { setForm.elements.accentColor.value = THEMES[setForm.elements.theme.value]; app.apply(app.readSettings()); }
    if (b.id === "forgetTrust") {
      app.state.resumeTrust = [];
      await app.save();
      app.settingsUi();
    }
    if (b.dataset.source) await app.chooseBackground(b.dataset.source);
    if (b.id === "pickBackground") await app.chooseBackground(app.S.backgroundType, true);
    if (b.id === "resetTerminal") {
      for (const [name, value] of Object.entries(TerminalColors.defaults)) setForm.elements[name].value = value;
      app.settingsUi();
      app.apply(app.readSettings());
    }
    if (b.id === "resetLook") {
      const d = { codexColor: "#7dd3fc", successColor: "#7fd88f", warningColor: "#e5c07b", errorColor: "#f08087", theme: "peach", accentColor: "#fab283", fgColor: "#eeeeee", userColor: "#d9f99d", bgColor: "#0a0a0a", panelColor: "#141414", fontFamily: "Cascadia Mono", fontSize: 14 };
      for (const [k, v] of Object.entries(d)) setForm.elements[k].value = v;
      app.settingsUi();
      app.apply(app.readSettings());
    }
  });
  $("#settings").addEventListener("close", () => { app.apply(app.readSettings()); app.focus?.focusInput(); });

  await app.apply({});
  app.manager.restore(info.state?.management);
  app.restore(info.state || {});
  app.manager.watch();
  for (const p of app.queueStart.splice(0)) p.start({ automatic:true });
  app.ready = true;
  if (app.active) app.refreshHome();
  app.refreshChips();
  app.refreshUsage(false);
  setInterval(async()=>{
    const minutes=Number(app.S.sleepMinutes);
    if(![30,60,180].includes(minutes))return;
    for(const p of app.panes.values())if(p.alive)await p.sleepAgent(minutes*60000);
  },60000);
  setInterval(() => app.refreshUsage(false), 300000);
  setInterval(() => app.refreshUsage(false,true,true), 45000);
  setInterval(() => { if (app.S.sidebar && !document.hidden && !$("#side").contains(document.activeElement)) app.renderSide(); }, 5000);
  app.pollSystem();
  app.renderSide();
  if (!app.S.setupDone) app.openSetup();
})();

// HEXOR_8 mark, then the block wordmark: 5x7 pixel letters in two greys.
function logo() {
  $("#logo").append(h("img", { src: "mark.svg", alt: "" }));
  const G = { M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"], O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"], L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"], T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"] };
  [..."MONOLITH"].forEach((ch, i) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 5 7");
    svg.setAttribute("shape-rendering", "crispEdges");
    G[ch].forEach((row, y) => [...row].forEach((on, x) => {
      if (on !== "1") return;
      const r = document.createElementNS(svg.namespaceURI, "rect");
      for (const [k, v] of Object.entries({ x, y, width: 1.02, height: 1.02, fill: i < 4 ? "#666" : "#d0d0d0" })) r.setAttribute(k, v);
      svg.append(r);
    }));
    $("#logo").append(svg);
  });
}
