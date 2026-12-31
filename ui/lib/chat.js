// Chat owns the structured timeline. The original xterm handles input, colors and unsupported output.
class ChatView {
  constructor(pane) {
    this.pane = pane;
    this.provider = pane.spec.kind === "codex" ? "Codex" : "Claude";
    this.log = pane.el.querySelector(".chatlog");
    // Resizing also fires scroll events. Only navigation should detach the reader.
    const intent = () => { this.scrollingUntil = performance.now() + 300; };
    this.log.addEventListener("wheel", intent, { passive:true });
    this.log.addEventListener("keydown", intent);
    this.log.addEventListener("pointerdown", intent);
    this.log.addEventListener("pointermove", e => { if (e.buttons) intent(); });
    this.log.addEventListener("scroll", () => {
      if (performance.now() < this.scrollingUntil)
        this.follow = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight <= 2;
    });
    this.observer = new ResizeObserver(() => this.pin());
    this.observer.observe(this.log);
    this.toggle = pane.el.querySelector("[data-a=view]");
    this.toggle.onclick = () => this.show(!this.visible);
    this.disclosure = h("button", { type:"button", onclick: () => { this.pinned = !this.expanded; this.live(this.pinned, true); } });
    const key = (label, data, title) => h("button", { type:"button", textContent:label, title,
      onclick: () => {
        if (!pane.alive || !this.visible || !this.expanded) return;
        pane.term.focus();
        hex.write(pane.uid, data);
      }
    });
    this.working = h("span",{className:"working",role:"status"});
    pane.body.before(h("nav", { className:"livebar", ariaLabel:"Live terminal controls" },
      this.disclosure, this.working, key("↑", "\x1b[A", "Up arrow"), key("↓", "\x1b[B", "Down arrow"),
      key("Enter", "\r", "Send Enter to terminal"), key("Esc", "\x1b", "Send Escape to terminal")));
    this.reset();
    this.show(pane.spec.view === "chat", false);
  }

  reset() {
    this.generation = (this.generation || 0) + 1;
    this.pinned = false;
    this.working.textContent = "";
    this.follow = true;
    this.scrollingUntil = 0;
    this.tools = null;
    this.pendingPrompt = "";
    this.lastReply = "";
    this.observer.disconnect();
    this.observer.observe(this.log);
    this.log.replaceChildren();
    this.live(true);
  }

  live(open, focus = false) {
    // With no extra composer the live terminal is Chat's only input.
    const terminalOnly = this.visible && this.pane.comp.el.hidden;
    if (terminalOnly) open = true;
    this.expanded = open;
    this.disclosure.textContent = open ? "▾ Live" : "▸ Live";
    this.disclosure.title = open ? "Collapse terminal" : "Open live terminal";
    this.disclosure.disabled = !!terminalOnly;
    if (terminalOnly) {
      this.disclosure.textContent = "Live";
      this.disclosure.title = "Show the message box to collapse Live";
    }
    this.disclosure.setAttribute("aria-expanded", String(open));
    const p = this.pane;
    p.body.inert = !!this.visible && !open;
    p.el.classList.toggle("live", open);
    p.fitSoon();
    if (focus && this.visible) p.focusInput();
  }

  show(visible, save = true) {
    const p = this.pane;
    this.visible = visible;
    p.spec.view = visible ? "chat" : "terminal";
    p.updateComposer();
    this.toggle.textContent = visible ? "Terminal" : "Chat";
    this.toggle.title = "Switch to " + this.toggle.textContent + Keys.label(" (Ctrl+Shift+J)",this.pane.app.info.platform);
    this.toggle.setAttribute("aria-label", this.toggle.title);
    for (const button of p.el.querySelectorAll(".reader button"))
      button.setAttribute("aria-pressed", String(button.dataset.a === p.spec.view));
    this.log.hidden = !visible;
    p.el.classList.toggle("reading", visible);
    this.live(this.expanded);
    if (visible) {
      p.el.querySelector(".pfind").hidden = true;
      this.pin();
    }
    if (save) { p.app.changed(); p.focusInput(); }
  }

  pin() {
    if (this.follow && this.visible) this.log.scrollTop = this.log.scrollHeight;
  }

  append(node) {
    this.log.append(node);
    this.observer.observe(node);
    this.pin();
  }

  row(type, title, text, stamp) {
    if(type==="mine" && /^MONOLITH_(RESULTS|MESSAGE) \(/.test(text)){
      try{
        const items=JSON.parse(text.slice(text.indexOf("[")));
        if(Array.isArray(items) && items.length && items.every(x=>typeof x?.title==="string" && typeof x.result==="string")){
          return h("details",{className:"toolgroup workerResults"},
            h("summary",{textContent:items.map(x=>x.title+" · "+x.status).join("   /   ")}),
            items.map(x=>h("div",{},h("b",{textContent:x.title}),h("pre",{textContent:x.result}))));
        }
      }catch{} // Older history may end in the middle of a long message.
    }
    const body = h("div", { className: "prose" });
    if (type === "reply") formatReply(body, text);
    else body.textContent = text;
    const time = stamp ? new Date(stamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    return h("article", { className: "turn " + type },
      h("header", {}, h("strong", { textContent: title }), h("time", { textContent: time })), body);
  }

  async restore(id, cursor, previous) {
    const generation = this.generation;
    const page = await hex.transcript(this.pane.uid, id, cursor).catch(() => null);
    if (generation !== this.generation) return;
    if (!page) {
      if (previous) previous.disabled = false;
      this.pane.app.toast("Saved messages unavailable. Live terminal remains available.");
      return;
    }
    const fragment = document.createDocumentFragment();
    if (page.older) {
      const more = h("button", { type:"button", className:"ghost older", textContent:"Earlier messages",
        onclick: () => { more.disabled = true; this.restore(id, page.older, more); } });
      fragment.append(more);
    }
    let group;
    for (const item of page.items) {
      if (item.role === "tool") {
        if (!group) {
          group = h("details", { className:"toolgroup", open:this.pane.app.S.expandTools }, h("summary"));
          fragment.append(group);
        }
        group.append(h("div", {}, h("b", {textContent:item.name}), h("pre", {textContent:item.text})));
        const count = group.childElementCount - 1;
        group.firstChild.textContent = count === 1 ? item.name : count + " tool records";
      } else {
        group = null;
        if (item.role === "compact") {
          fragment.append(h("div", {className:"turn compact",textContent:"Conversation compacted"}));
          continue;
        }
        const mine = item.role === "user";
        fragment.append(this.row(mine ? "mine" : "reply", mine ? "You" : this.provider, item.text, item.at));
      }
    }
    const old = this.log.scrollHeight;
    previous?.remove();
    for (const node of fragment.children) this.observer.observe(node);
    this.log.prepend(fragment);
    if (previous) this.log.scrollTop += this.log.scrollHeight - old;
    else this.pin();
    this.pane.scheduleColors();
  }

  begin(text, composer = false) {
    this.tools = null;
    this.pendingPrompt = "";
    if (/^\s*\//.test(text)) { this.live(true); return; }
    if (composer) this.pendingPrompt = text.trim();
    this.lastReply = "";
    if (this.pane.spec.kind === "claude" && !this.pinned && this.expanded && this.pane.state !== "approval")
      this.live(false, this.pane.body.contains(document.activeElement));
    this.append(this.row("mine", "You", text, Date.now()));
  }

  event(e) {
    if (["Stop","StopFailure","SessionEnd","PermissionRequest"].includes(e.event)) this.working.textContent = "";
    if (e.event === "UserPromptSubmit") {
      this.working.textContent = "Working…";
      if (e.prompt && this.pendingPrompt !== e.prompt.trim()) this.begin(e.prompt);
      this.pendingPrompt = "";
    }
    if (e.event === "PreToolUse") {
      this.working.textContent = "Working · " + (e.tool || "Tool");
      if (!this.tools?.parentNode) {
        this.tools = h("details", { className: "toolgroup", open: this.pane.app.S.expandTools }, h("summary"));
        this.append(this.tools);
      }
      this.tools.append(h("div", {}, h("b", { textContent: e.tool }), h("code", { textContent: e.arg })));
      const count = this.tools.childElementCount - 1;
      this.tools.firstChild.textContent = count + (count === 1 ? " tool call" : " tool calls");
    }
    for (const item of e.replies || []) {
      this.tools = null;
      this.lastReply = item.text.trim();
      this.append(this.row("reply",this.provider,item.text,item.at || Date.now()));
    }
    if (e.event === "Stop" && (e.reply || this.lastReply)) {
      if (e.reply && e.reply.trim() !== this.lastReply)
        this.append(this.row("reply", this.provider, e.reply, Date.now()));
      if (!this.pinned && this.expanded) this.live(false, this.pane.body.contains(document.activeElement));
    }
    if (e.event === "PermissionRequest" || e.type === "permission_prompt" || e.type === "elicitation_dialog" || e.type === "agent_needs_input" || (e.event === "Stop" && !e.reply && !this.lastReply)) {
      this.live(true, this.pane.app.focus === this.pane && !document.querySelector("dialog[open]"));
    }
    if (e.event === "StopFailure") this.append(this.row("failure", "Error", e.message || "Request failed", Date.now()));
  }

  dispose() { this.observer.disconnect(); this.generation++; }
}

// Small safe subset of Markdown. All untrusted text stays in text nodes.
function inlineText(node,text) {
  for (const part of text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g)) {
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link && URL.canParse(link[2])) {
      node.append(h("a",{href:link[2],title:link[2],textContent:link[1],onclick:e=>{
        e.preventDefault();
        hex.openUrl(link[2]);
      }}));
    } else if (/^`[^`]+`$/.test(part)) node.append(h("code",{textContent:part.slice(1,-1)}));
    else if (/^\*\*[^*]+\*\*$/.test(part)) node.append(h("strong",{textContent:part.slice(2,-2)}));
    else node.append(part);
  }
  return node;
}

function codeBlock(text,language) {
  const code = h("code"), diff = /^(diff|patch)$/i.test(language) || /^@@ .+ @@/m.test(text);
  for (const line of text.split(/(?<=\n)/)) {
    const kind = !diff ? "" : /^[+]/.test(line) ? "added" : /^-/.test(line) ? "removed" : "";
    const parent = kind ? h("span",{className:kind}) : code;
    if (kind) code.append(parent);
    const tokens = line.split(/(\b(?:const|let|return|if|else|function|def|class|import|true|false|null|async|await|from|for|while|var|void|int|float|bool|new|public|private|static|yield|try|catch|throw|export|switch|case|struct|include|None|True|False)\b|"[^"\n]*"|'[^'\n]*'|\b\d+\b)/g);
    tokens.forEach((token,i)=>parent.append(i%2 ? h("span",{
    className:/^["']/.test(token) ? "literal" : "keyword", textContent:token
    }) : token));
  }
  const copy = h("button",{type:"button",textContent:"Copy",ariaLabel:"Copy code",onclick:()=>{
    hex.clipWrite(text);
    copy.textContent = "Copied";
    setTimeout(()=>copy.textContent="Copy",1500);
  }});
  return h("div",{className:"snippet"},h("div",{},language,copy),h("pre",{},code));
}

function formatReply(body,text) {
  const lines = text.split(/\r?\n/);
  const cells = line => line.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());
  let list, paragraph;
  for (let i=0;i<lines.length;i++) {
    const line = lines[i];
    const item = line.match(/^\s*([-*+]|\d+\.)\s+(.+)/);
    if (item) {
      const tag = /\d/.test(item[1]) ? "ol" : "ul";
      if (list?.localName !== tag) {
        list = h(tag,tag==="ol" ? {start:parseInt(item[1],10)} : {});
        body.append(list);
      }
      list.append(inlineText(h("li"),item[2]));
      paragraph = null;
      continue;
    }
    const fence = line.match(/^\s*```([^`]*)$/);
    const heading = line.match(/^(#{1,6})\s+(.+)/);
    if (fence) {
      const block = [];
      while (++i<lines.length && !/^\s*```\s*$/.test(lines[i])) block.push(lines[i]);
      const code = block.join("\n").replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g,"");
      const parent = list && /^\s/.test(line) ? list.lastChild : body;
      parent.append(codeBlock(code,fence[1].trim()));
      if (parent === body) list = null;
    } else if (heading) {
      body.append(inlineText(h("h"+heading[1].length),heading[2]));
    } else if (line.includes("|") && lines[i+1]?.includes("|") && cells(lines[i+1]).every(c=>/^:?-{3,}:?$/.test(c))) {
      const row = (value,tag) => h("tr",{},cells(value).map(c=>inlineText(h(tag),c)));
      const table = h("table",{},h("thead",{},row(line,"th")));
      const rows = h("tbody");
      i++;
      while (lines[i+1]?.includes("|")) rows.append(row(lines[++i],"td"));
      table.append(rows);
      body.append(h("div",{className:"tablewrap"},table));
    } else if (line.trim()) {
      if (!paragraph) {
        paragraph = h("p");
        body.append(paragraph);
      } else paragraph.append("\n");
      inlineText(paragraph,line);
      list = null;
      continue;
    }
    paragraph = null;
    if (!fence) list = null;
  }
}
