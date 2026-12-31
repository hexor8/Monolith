// Runs MONOLITH away from the real one: throwaway home + app data, and a fake Claude on PATH.
//   npm run sandbox   opens a window you can click around in (data is made fresh each time)
//   npm run smoke     out of sight: starts it, drives it, fails on any error, saves pictures to .sandbox/shots
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const measure = process.argv.includes("--measure");
const probe = process.argv.includes("--native-probe");
const glass = process.argv.includes("--desktop");
const deep=process.argv.includes("--deep");
const smoke = deep || measure || probe || process.argv.includes("--smoke");
const box = path.join(root, ".sandbox", process.argv.includes("--boss")?"boss":deep ? "deep" : measure ? "measure" : probe ? "probe" : smoke ? glass ? "desktop-smoke" : "smoke" : "open");
// Windows derives the app-data folder from the home folder, so it has to exist in there.
const home = path.join(box, "home"), roaming = path.join(home, "AppData", "Roaming"), local = path.join(home, "AppData", "Local"), data = path.join(box, "data"), bin = path.join(box, "bin");
fs.rmSync(box, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
for (const d of [home, data, bin, path.join(box, "tmp"), roaming, local]) fs.mkdirSync(d, { recursive: true });
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

put(path.join(bin, "claude.cmd"), `@"${process.execPath}" "${path.join(root, "tools", "fake-claude.js")}" %*\r\n`);
put(path.join(bin, "codex.cmd"), `@"${process.execPath}" "${path.join(root, "tools", "fake-codex.js")}" %*\r\n`);
put(path.join(bin, "opencode.cmd"), '@"'+process.execPath+'" "' + path.join(root,"tools","fake-opencode.js")+'" %*\r\n');
if (process.platform !== "win32") for (const name of ["claude", "codex","opencode"]) {
  put(path.join(bin, name), `#!/bin/sh\nexec "${process.execPath}" "${path.join(root, "tools", `fake-${name}.js`)}" "$@"\n`);
  fs.chmodSync(path.join(bin, name), 0o755);
}
put(path.join(home, ".claude-work", ".monolith-account"), "sandbox");
put(path.join(home, ".claude-deepseek", ".monolith-account"), "sandbox");
let demoFile;
["Fix the login form", "Plan the new landing page", "Rename photos by date", "Speed up the export"].forEach((title, i) => {
  const cwd = path.join(home, "Projects", ["shop", "site", "photos", "exporter"][i]);
  fs.mkdirSync(cwd, { recursive: true });
  const sessionId = `0000000${i}-1111-4222-8333-444444444444`;
  const file = path.join(home, ".claude", "projects", cwd.replace(/[^a-zA-Z0-9]/g,"-"), sessionId + ".jsonl");
  if (!i) demoFile = file;
  let parentUuid = null;
  const records = [];
  const add = (role,content) => {
    const uuid = crypto.randomUUID();
    const message = role==="user" ? {role,content} : {role,content,id:"msg_"+uuid,type:"message",model:"claude-sonnet-4-5",stop_reason:"end_turn",usage:{input_tokens:4,output_tokens:10}};
    records.push({uuid,parentUuid,sessionId,cwd,type:role,message,timestamp:new Date().toISOString(),isSidechain:false,userType:"external",version:"2.1.0"});
    parentUuid = uuid;
  };
  add("user",title);
  add("assistant",[{type:"text",text:"Checking the form."},{type:"tool_use",name:"Read",id:"toolu_demo",input:{file_path:"login.js"}}]);
  add("user",[{type:"tool_result",tool_use_id:"toolu_demo",content:"const valid = true;"}]);
  add("assistant",[{type:"text",text:"The form is valid.\n\n```js\nconst valid = true;\n```"}]);
  add("user","Show the next step");
  add("assistant",[{type:"text",text:"Run the checks."}]);
  put(file,records.map(r=>JSON.stringify(r)).join("\n")+"\n");
});
const cwd = path.join(home, "Projects", "shop");
// An existing settings.json means "already set up", so the first-run setup stays closed. setup() below opens it.
put(path.join(data, "settings.json"), JSON.stringify({ bypass: false, codexFullAccess: true, notch: false, desktopGlass:glass, cwd, recentDirs: [cwd, path.join(home, "Projects", "site")] }));

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CODEX|OPENAI|CLAUDE|ANTHROPIC|MONOLITH|ELECTRON|path$)/i.test(k)));
const real = (process.env.PATH || "").split(path.delimiter).filter((d) => d && !["opencode.exe","opencode.cmd","opencode","codex.exe", "codex.cmd", "codex", "claude.exe", "claude.cmd", "claude"].some((f) => fs.existsSync(path.join(d, f))));
Object.assign(env, { PATH: [bin, path.dirname(process.execPath), ...real].join(path.delimiter), USERPROFILE: home, HOME: home,
  CODEX_HOME: path.join(home, ".codex"), APPDATA: roaming, LOCALAPPDATA: local, TEMP: path.join(box, "tmp"), TMP: path.join(box, "tmp"), MONOLITH_DATA: data });

if (smoke && !probe) env.MONOLITH_FAKE_TRUST = "1";
const digest = () => crypto.createHash("sha256").update(fs.readFileSync(demoFile)).digest("hex");
const originalHash = digest();
if (probe) {
  // Only the explicit native test uses the installed executable. Never send a prompt or
  // supply a login, trust decision, permission override or production service URL.
  const cli = execFileSync("where.exe", ["claude.exe"], {encoding:"utf8"}).trim().split(/\r?\n/)[0];
  if (!path.isAbsolute(cli) || !cli.endsWith("claude.exe")) throw Error("Missing Claude");
  for (const k of Object.keys(env)) if (!/^(PATH|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|TEMP|TMP|SYSTEMROOT|SYSTEMDRIVE|COMSPEC|WINDIR|PATHEXT|PROGRAMFILES.*|MONOLITH_DATA|CODEX_HOME|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS)$/i.test(k)) delete env[k];
  Object.assign(env,{ CLAUDE_CONFIG_DIR:path.join(home,".claude"), CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:"1",
    DISABLE_AUTOUPDATER:"1", ANTHROPIC_BASE_URL:"http://127.0.0.1:1", HTTP_PROXY:"http://127.0.0.1:1", HTTPS_PROXY:"http://127.0.0.1:1",NO_PROXY:"127.0.0.1,localhost" });
  put(path.join(home,".claude",".claude.json"), JSON.stringify({hasCompletedOnboarding:true, theme:"dark"}));
  console.log(execFileSync(cli,["--version"],{cwd,env,encoding:"utf8"}).trim());
  put(path.join(bin,"claude.cmd"),`@set "CLAUDE_CONFIG_DIR=${path.join(home,".claude")}"\r\n@if "%~1"=="auth" (\r\n@"${process.execPath}" "${path.join(root,"tools","fake-claude.js")}" %*\r\n) else (\r\n@"${cli}" %*\r\n)\r\n`);
}

// First-run setup: sign in to a new Codex account from it, come back, and check each account gets its own CODEX_HOME.
async function setup({js,shot,until}) {
  await js("app.apply({setupDone:false}).then(()=>app.openSetup())");
  await until("account list", () => js("[...document.querySelectorAll('#setup li')].map(l=>l.textContent).join('|').match(/Signed in · pro.*Not signed in/)"));
  await shot("setup");
  await js("void app.addAccount('codex')"); // nobody signed in: no name question, straight to sign-in
  await until("main signed in", () => js("document.querySelector('#setup').open && app.codexAuth.main.loggedIn === true && app.codexAccounts.length === 1 && !app.panes.size"));
  await js("void app.addAccount('codex')");
  await until("name form", () => js("!!document.querySelector('dialog.modal[open] input[name=name]')"));
  await js("(()=>{const d=document.querySelector('dialog.modal[open]'); d.querySelector('[name=name]').value='Team@mail.com'; d.querySelector('.primary').click()})()");
  await until("back in setup, signed in", () => js("document.querySelector('#setup').open && app.codexAuth.team?.loggedIn === true && ![...app.panes.values()].some(p=>p.spec.kind==='login')"));
  await shot("setup-two-codex");
  const readings=await js("Promise.all(['main','team'].map(a=>hex.tracker('codex',a)))");
  if(readings[0].tokens!==100 || readings[1].tokens!==500 || readings[1].limits[0].label!=="90 min")throw Error("Codex account isolation");
  // Claude, with a name people really type; "work" is taken, and the sign-in must land in the new folder only.
  await js("void app.addAccount('claude')");
  await until("Claude name form", () => js("!!document.querySelector('dialog.modal[open] input[name=name]')"));
  await js("(()=>{const d=document.querySelector('dialog.modal[open]'); d.querySelector('[name=name]').value='Work@mail.com'; d.querySelector('.primary').click()})()");
  await until("Claude account signed in", () => js("document.querySelector('#setup').open && app.authInfo['work-2']?.loggedIn === true && !app.panes.size"));
  if (!fs.existsSync(path.join(home, ".claude-work-2", ".credentials.json")) || fs.existsSync(path.join(home, ".claude-work", ".credentials.json"))) throw Error("Claude sign-in used the wrong folder");
  await js("app.setDefaultAccount('team','codex').then(()=>document.querySelector('#setupDone').click())");
  await until("setup finished", () => js("app.S.setupDone === true && !document.querySelector('#setup').open"));
  await js("app.apply({askNames:false}).then(()=>{app.open([{...app.launchSpec('codex'),title:'T'},{...app.launchSpec('codex'),codexAccount:'main',title:'M'}])})");
  await until("own CODEX_HOME each", () => js("['T','M'].map(t=>[...app.panes.values()].find(p=>p.spec.title===t)?.screenText().match(/home (\\S+)/)?.[1]).join() === '.codex-team,.codex'"));
  await js("void app.switchCodexAccount([...app.panes.values()].find(p=>p.spec.title==='M'),'team')");
  await until("switch question", () => js("!!document.querySelector('dialog.modal[open] .primary')"));
  await js("document.querySelector('dialog.modal[open] .primary').click()");
  await until("switched pane", () => js("[...app.panes.values()].find(p=>p.spec.title==='M').screenText().includes('.codex-team') && [...app.panes.values()].every(p=>p.alive)")).catch(async e=>{
    console.log("Switch details",await js("[...app.panes.values()].map(p=>[p.spec.title,p.state,p.alive,p.screenText().slice(-160)])"));
    throw e;
  });
  await new Promise(r => setTimeout(r, 700));
  if (!await js("[...app.panes.values()].every(p=>p.alive)")) throw Error("old process exit stopped the switched pane");
  await js("app.openSettings('Accounts')");
  await shot("settings-accounts");
  await js("document.querySelector('#settings').close(); void app.closeWorkspace(app.active)");
  await until("close question", () => js("!!document.querySelector('dialog.modal[open] .primary, dialog.modal[open] .danger')"));
  await js("document.querySelector('dialog.modal[open] :is(.primary,.danger)').click()");
  await until("setup panes closed", () => js("!app.panes.size"));
  await js("app.apply({askNames:true, provider:'claude'}).then(()=>{document.querySelector('#provider').value='claude'; app.updateProvider(); app.show(null)})");
}

async function nativeProbe({js,cdp,shot,sleep,until}) {
  await js("app.apply({defaultView:'chat',askNames:false})");
  for (const mode of ["new","resume","manager"]) {
  if (mode==="manager") {
    // Disable all automation. Only check startup flags and trust-screen handling.
    await js("app.manager.paused=true; app.manager.id=crypto.randomUUID(); void app.open([{...app.launchSpec('claude'),uid:app.manager.id,cwd:app.info.home}])");
    await until("manager started",()=>js("app.manager.pane?.pid"));
  } else
  if (mode === "resume") {
    await js("app.resume(app.sessionList.find(s=>s.id.startsWith('00000000')))");
    await until("restored chat",()=>js("app.focus?.chat?.log.querySelectorAll('.mine').length===2"));
  } else {
    await js("app.open([{...app.launchSpec('claude'),cwd:app.info.home}]); void 0");
    await until("native new chat",()=>js("app.focus?.chat.visible"));
  }
  // The first decision is for the user. Exercise navigation ONLY, never Enter or trust.
  await until("native trust choice",()=>js("app.focus.screenText().includes('No, exit') && /trust/i.test(app.focus.screenText())"));
  const selected = () => js("app.focus.screenText().split('\\n').find(line=>line.includes('❯'))");
  await sleep(1700);
  if(await js("app.manager.ready(app.focus)")) throw Error("Manager classified trust choice as a prompt");
  await shot(mode+"-startup");
  const initial = await selected();
  const offered = await js("!!app.focus.el.querySelector('.rememberTrust:not([hidden])')");
  if (offered !== (mode === "resume")) throw Error("wrong trust shortcut for " + mode);
  if (!initial?.includes("No, exit")) throw Error("unrecognized native trust selection");
  const point = await js(`(()=>{const b=app.focus.el.querySelector('[title="Down arrow"]').getBoundingClientRect();return {x:b.left+6,y:b.top+6}})()`);
  for (const type of ["mousePressed","mouseReleased"]) await cdp("Input.dispatchMouseEvent",{type,...point,button:"left",clickCount:1});
  await sleep(300);
  await shot(mode+"-navigation");
  await until("mouse down arrow",async()=> (await selected())?.includes("Yes"));
  if(await js("app.manager.ready(app.focus)")) throw Error("Manager classified affirmative trust as a prompt");
  for (const type of ["keyDown","keyUp"]) await cdp("Input.dispatchKeyEvent",{type,key:"ArrowUp",code:"ArrowUp",windowsVirtualKeyCode:38});
  await until("keyboard restored No",async()=> (await selected())?.includes("No, exit"));
  await shot(mode+"-native-chat");
  console.log("native probe",await js("({state:app.focus.state,hasPrompt:app.focus.screenText().includes('Fix the login form'),trust:/trust/i.test(app.focus.screenText()),interactive:!app.focus.body.inert})"));
  await js("app.focus.chat.show(false)");
  await shot(mode+"-native-terminal");
  if (digest()!==originalHash) throw Error("source changed");
  console.log("native arrows and unchanged transcript verified; trust unanswered");
  await js("app.closePane(app.focus,false)");
  }
}

const args = smoke ? ["-r", path.join(root, "tools", "offscreen.js"), "--remote-debugging-port=0", `--disable-renderer-backgrounding`, "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion", "--mute-audio", root] : [root];
const child = spawn(createRequire(import.meta.url)("electron"), args, { env, cwd: root, stdio: smoke ? "ignore" : "inherit" });
if (!smoke) child.on("exit", (c) => process.exit(c ?? 0));
else {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (what, fn, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) { const v = await fn(); if (v) return v; } throw new Error(`timed out: ${what}`); };
  const shots = path.join(root, ".sandbox", process.argv.includes("--boss")?"boss-shots":deep ? "deep-shots" : measure ? "measure-shots" : probe ? "probe-shots" : glass ? "desktop-shots" : "shots"), errors = [];
  fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });
  let failed = null;
  try {
    const portFile = path.join(data, "DevToolsActivePort");
    const port = await until("debug port", () => fs.existsSync(portFile) && fs.readFileSync(portFile, "utf8").split("\n")[0]);
    const page = await until("window", async () => { try { return (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page" && /index\.html/.test(t.url)); } catch { return null; } });
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
    let n = 0; const jobs = new Map();
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) {
        const pending=jobs.get(d.id);
        jobs.delete(d.id);
        if (d.error) pending?.reject(new Error(d.error.message));
        else pending?.resolve(d);
        return;
      }
      if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value || a.description).join(" "));
    };
    ws.onclose=()=>{
      for(const pending of jobs.values()) pending.reject(new Error("Electron disconnected during "+pending.method));
      jobs.clear();
    };
    const cdp = (method, params = {}) => new Promise((resolve,reject) => {
      if(ws.readyState!==WebSocket.OPEN) return reject(new Error("Electron disconnected before "+method));
      jobs.set(++n,{resolve,reject,method});
      ws.send(JSON.stringify({id:n,method,params}));
    });
    const js = async (expression) => {
      const r = (await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result;
      if (r.exceptionDetails) throw new Error(`${expression}: ${r.exceptionDetails.exception?.description}`);
      return r.result.value;
    };
    const shot = async (name) => { await sleep(400); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from((await cdp("Page.captureScreenshot")).result.data, "base64")); };
    await cdp("Runtime.enable");

    await until("past sessions on the home screen", () => js("document.querySelectorAll('#sessions li').length >= 4"));
    if (await js("document.querySelector('#settings').textContent.includes('since launch')")) throw Error("Stale Chat help");
    if (!(await js("hex.init().then((i) => i.home)")).startsWith(box)) throw new Error("NOT isolated: the app sees the real home folder");
    if (glass && process.platform === "win32") {
      if (!await js("app.info.desktopGlass && document.documentElement.matches('.desktop-glass') && document.querySelectorAll('.glassControl').length===3")) throw Error("Native desktop window missing");
      const bounds = await js("innerWidth+'x'+innerHeight");
      await js("hex.glassControl('fit')");
      await sleep(300);
      console.log("  Desktop fit",bounds,"->",await js("innerWidth+'x'+innerHeight"));
      await js("hex.glassControl('fit')");
      await until("restored desktop window", () => js(`innerWidth+'x'+innerHeight==='${bounds}'`));
      await js("app.apply({surfaceTransparency:100,terminalTransparency:100})");
      await cdp("Emulation.setDefaultBackgroundColorOverride",{color:{r:0,g:0,b:0,a:0}});
      const capture = (await cdp("Page.captureScreenshot")).result.data;
      const alpha = await js(`(async()=>{
        const im = new Image(); im.src="data:image/png;base64,${capture}"; await im.decode();
        const c = document.createElement("canvas"); c.width=im.width; c.height=im.height;
        const ctx = c.getContext("2d"); ctx.drawImage(im,0,0);
        return [[4,4],[5,100],[innerWidth-42,innerHeight/2]].map(([x,y])=>ctx.getImageData(x,y,1,1).data[3]);
      })()`);
      console.log("  Backdrop alpha",alpha);
      if (!alpha.every(a=>a<10)) throw Error("Opaque desktop backing");
      await js("app.apply({desktopGlass:false,surfaceTransparency:76})");
      if (await js("app.hasBackdrop || document.documentElement.matches('.desktop-glass')")) throw Error("Disabling desktop did not restore solid fills");
    }
    if (process.argv.includes("--boss")) {
      await js("app.apply({askNames:false,defaultView:'chat'})");
      await js("app.open([{...app.launchSpec('claude'),title:'Coordinator',renamed:true}]).then(()=>true)");
      await (await import("./boss.mjs")).testBoss({js,shot,until,sleep,data,home});
      await js("hex.killAll()");
    } else if (process.argv.includes("--speed")) {
      await js("app.apply({askNames:false,defaultView:'terminal'})");
      await js("app.open(['Boss','Open'].map(title=>({...app.launchSpec('claude'),title,renamed:true}))).then(()=>true)");
      await until("both idle",()=>js("[...app.panes.values()].every(p=>app.manager.ready(p))"));
      await js("app.manager.id=[...app.panes.keys()][0];void 0");
      const log=path.join(data,"timing.log");
      for(const fresh of [false,true,false,true,false,true]){
        const start=await js(`(async()=>{
          const m=app.manager, now=Date.now(), task="DispatchTiming"+now, p=m.workers()[0];
          await m.run(${fresh}?"start_agent":"send",${fresh}?{folder:p.spec.cwd,kind:"claude",title:"New",task}:{id:p.uid,task});
          return now;
        })()`);
        const line=await until("received",()=>fs.existsSync(log)&&fs.readFileSync(log,"utf8").split("\n").find(x=>x.includes("DispatchTiming"+start)));
        console.log(fresh?"new":"open",Number(line.split(" ")[0])-start);
        await sleep(1620);
      }
      await js("hex.killAll()");
    } else if (process.argv.includes("--git")) {
      // Two agents from the start form, each in its own worktree; then the diff window, the status line and the token count.
      const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a]);
      fs.writeFileSync(path.join(cwd, "login.js"), "const valid = false;\n");
      git(cwd, "init", "-q"); git(cwd, "add", "."); git(cwd, "commit", "-qm", "start");
      await js("app.apply({askNames:false}).then(()=>{$('#options').click(); $('#worktree').click(); $('#count').value='2'})");
      await shot("git-options");
      await js("$('#go').click()");
      await until("two worktrees", () => js("app.panes.size===2 && [...app.panes.values()].every(p=>p.alive && p.spec.cwd.includes('shop.worktrees'))"));
      const dirs = await js("[...app.panes.values()].map(p=>p.spec.cwd)");
      if (dirs[0] === dirs[1]) throw Error("Both agents share a folder");
      fs.writeFileSync(path.join(dirs[0], "login.js"), "const valid = true;\n");
      fs.writeFileSync(path.join(dirs[0], "new file.js"), "// <img src=x>\n");
      await sleep(1500);
      await js("hex.write([...app.panes.keys()][0], 'say hello\\r')");
      await until("status line", () => js("/1 finished · 1 ready/.test($('.fleet')?.textContent)"));
      await js("void app.showChanges([...app.panes.values()][0])");
      await until("diff window", () => js("$('.diff .add')?.textContent.trim()"));
      if (!await js("$('.diff .del').textContent.includes('false') && $('.diff').textContent.includes('<img src=x>') && !$('.diff img') && /^2 files/.test($('.modal p').textContent)")) throw Error("Wrong changes");
      await shot("git-changes");
      await js("$('.modal .actions button').click(); $('#count').value='1'; app.show(null)");
      await js("app.resume(app.sessionList.find(s=>s.id.startsWith('00000000')))");
      await until("resumed", () => js("app.focus?.spec.sessionId?.startsWith('00000000') && app.focus.alive"));
      await js("app.openCard=app.focus.uid; app.renderSide()");
      await until("token count", () => js("/Used so far: \\d+ in/.test($('.ctx')?.textContent)"));
      await js("$('.ctx').scrollIntoView({block:'end'})");
      await shot("git-tokens");
      await js("app.show(null); $('#provider').value='opencode'; app.updateProvider(); app.refreshHome()");
      await until("OpenCode discovery",()=>js("$('#ocModel').textContent.includes('Free') && app.sessionList[0]?.kind==='opencode'"));
      const bothSizes=async name=>{
        for(const [width,height] of [[760,480],[1320,820]]){
          await cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
          await shot(name+"-"+width);
        }
      };
      await bothSizes("opencode");
      await js("void app.open([{...app.launchSpec('claude'),title:'Sleep test'}])");
      await until("wake test ready",()=>js("app.focus?.screenText().includes('Fake Claude') && app.focus.spec.title==='Sleep test'"));
      await js("app.focus.comp.ta.value='Between tools';app.focus.submit()");
      await until("saved turn",()=>js("app.focus.finished && app.manager.prompt(app.focus)"));
      const saved=await js("app.focus.spec.sessionId");
      if(await js("hex.sleepCheck(app.focus.uid,app.focus.pid+1,'"+saved+"')"))throw Error("Sleep check accepted another process");
      if(!await js("app.focus.sleepAgent()"))throw Error("Safe sleep refused: "+await js("JSON.stringify([app.focus.idleConfirmed,app.focus.backgroundRisk,app.manager.reason(app.focus),app.focus.state,app.focus.terminalDraft])"));
      await until("sleep",()=>js("!app.focus.pid && app.focus.statusLabel==='Asleep'"));
      await bothSizes("sleep");
      await js("app.apply({dictation:'off'})");
      if(!await js("[...document.querySelectorAll('#wisprBtn,.dictate')].every(b=>b.hidden)"))throw Error("Mic still visible");
      await js("app.apply({dictation:'auto'})");
      await js("[...document.querySelectorAll('.agent')].find(a=>a.dataset.uid===app.focus.uid).click()");
      await until("wake same session",()=>js("app.focus.spec.sessionId==='"+saved+"' && app.focus.screenText().includes('Final reply') && app.focus.alive"));
      await js("app.closePane(app.focus,false);app.show(null);$('#provider').value='opencode';app.updateProvider()");

      await js("app.apply({usageChoice:'opencode'}).then(()=>app.renderSide())");
      await until("OpenCode usage",()=>js("$('#limits').textContent.includes('24 tokens')"));
      await bothSizes("oc-usage");
      await js("app.openSettings('Behaviour');document.querySelector('[name=sleepMinutes]').closest('label').scrollIntoView({block:'center'})");
      await bothSizes("preferences");
      await js("$('#settings').close()");
      await js("app.apply({usageChoice:'follow'})");
      await js("$('#ocModel').value='test/example-free'; void app.open([{...app.launchSpec(),title:'Mini'}])");
      await until("Mini",()=>js("app.focus?.screenText().includes('Fake OpenCode') && app.focus.spec.sessionId?.startsWith('ses_')"));
      const sid=await js("app.focus.spec.sessionId");
      for(const [input,label] of [["working","Working"],["end","Finished (estimated)"],["permission","Needs approval"],["error","Error"],["end","Connected"]]){
        await js("hex.write(app.focus.uid,'probe-"+input+"\\r')");
        await until("Mini "+label,()=>js("app.focus.statusLabel==='"+label+"'"));
      }
      await js("hex.write(app.focus.uid,'quotes % & \\\"\\rsecond\\r')");
      await until("OpenCode PTY",()=>js("app.focus.screenText().includes('OpenCode reply quotes % &') && app.focus.screenText().includes('second')"));
      await js("app.closePane(app.focus,false)");
      await js("void app.resume(app.state.closed[0])");
      await until("OpenCode resume",()=>js("app.focus?.screenText().includes('"+sid+"')"));
      await js("app.closePane(app.focus,false)");
      await js("$('#provider').value='claude';app.updateProvider();app.refreshHome()");
      // The second worktree fails: the first agent still starts, and the user is told.
      const panes = await js("app.panes.size");
      await js("app.open([{...app.launchSpec(),worktree:true},{...app.launchSpec(),cwd:'/',worktree:true}])");
      await until("one of two started", () => js(`app.panes.size===${panes + 1} && app.focus.alive && app.focus.spec.cwd.includes('shop.worktrees') && document.body.textContent.includes('Only 1 of 2 agents started. This folder is not a git project.')`));
      await js("hex.killAll()");
    } else if (measure) {
      await (await import("./bench.mjs")).benchmark({child,js,root,sleep,until,cdp});
    } else if (deep) {
      await (await import("./deep.mjs")).deep({js,shot,cdp,sleep,until,local,put});
    } else if (probe) {
      await nativeProbe({js,cdp,shot,sleep,until});
    } else if (!process.argv.includes("--review")) {
    const nameAgents = async (...names) => {
      await until("name fields", () => js("document.querySelectorAll('[data-agent-name]').length === " + names.length));
      await js(`document.querySelectorAll('[data-agent-name]').forEach((input,i)=>input.value=${JSON.stringify(names)}[i]); document.querySelector('.modal .primary').click()`);
      await cdp("Page.captureScreenshot");
      await until("naming complete", () => js("!document.querySelector('[data-agent-name]')"));
    };
    await setup({js,shot,until});
    async function clickControl(selector) {
      const pos = await js("(() => {const b=document.querySelector("+JSON.stringify(selector)+"),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return b.contains(document.elementFromPoint(x,y)) && getComputedStyle(b).webkitAppRegion!=='drag' ? {x,y}:null})()");
      if (!pos) throw Error("Unreachable header button "+selector);
      for (const type of ["mousePressed","mouseReleased"]) await cdp("Input.dispatchMouseEvent",{type,...pos,button:"left",clickCount:1});
      await until("menu opened",()=>js("!!$('#menu button')"));
    }
    await shot("1-home");
    if (!await js("!$('#breadcrumb') && !$('#where').offsetWidth && $('#more').getBoundingClientRect().left < (app.info.platform==='darwin' ? 130 : 12)")) throw Error("Studio menu should replace the breadcrumb");
    if (!await js("app.studio && $('#studioNav').offsetWidth && $('#overview').offsetHeight && $('#side').getBoundingClientRect().left === 0")) throw Error("missing Studio navigation");
    await js("$('#studioNav .findAgent').click()");
    if (!await js("$('#palette').open")) throw Error("Studio search");
    await js("$('#palette').close()");
    if (!await js("document.querySelector('#advanced').hidden && document.querySelector('#wisprBtn').hidden===!app.voice()")) throw Error("launcher clutter");
    await js("document.querySelector('#options').click()");
    if (!await js("document.querySelector('#count').offsetWidth")) throw Error("missing options");
    await js("document.querySelector('#count').value = '2'; document.querySelector('#go').click()");
    await nameAgents("Search", "Checkout");
    await until("two agents running", () => js("app.panes.size === 2 && [...app.panes.values()].every((p) => p.alive)"));
    await sleep(1500);
    const say = (i, text) => js(`hex.write([...app.panes.keys()][${i}], ${JSON.stringify(text + "\r")})`);
    await say(0, "say hello"); await say(1, "approve this");
    await until("a finished and a waiting agent", () => js("(() => { const s = [...app.panes.values()].map((p) => p.state); return s[0] !== s[1] && !s.includes('running') && !s.includes('starting'); })()"));
    console.log("  agent states:", await js("[...app.panes.values()].map((p) => p.state).join(', ')"));
    const launchTheme = async () => {
      const uid = await js("app.focus.uid");
      return JSON.parse(fs.readFileSync(path.join(data,"run",uid+".json"),"utf8")).theme;
    };
    if (await launchTheme() !== undefined || !await js("app.S.claudeTerminal==='native' && app.focus.marks.size===0 && !('red' in app.focus.term.options.theme)"))
      throw Error("Native mode forced a theme or terminal highlight");
    const colourPids = await js("[...app.panes.values()].map(p=>p.pid).join(',')");
    const codexStyle = await js("JSON.stringify(app.palette('codex'))");
    const field = (name, value) => js("(()=>{const i=document.querySelector('[name="+name+"]');i.value="+JSON.stringify(value)+";i.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await js("app.openSettings('Look')");
    await shot("terminal-default");
    await field("claudeTerminal","custom");
    await field("claude_red","#ff3180");
    await field("claude_foreground","#d5eefe");
    await until("custom palette on all Claude panes",()=>js("[...app.panes.values()].every(p=>p.term.options.theme.red==='#ff3180' && p.term.options.theme.foreground==='#d5eefe')"));
    if(await js("JSON.stringify(app.palette('codex'))")!==codexStyle) throw Error("Claude palette leaked to Codex");
    await shot("terminal-custom");
    await field("claudeTerminal","native");
    await until("native restores terminal defaults",()=>js("!('red' in app.focus.term.options.theme) && !$('#terminalSwatches').offsetWidth"));
    await field("claudeTerminal","custom");
    await until("palette persisted",()=>js("hex.init().then(i=>i.settings.claude_red==='#ff3180' && i.settings.claudeTerminal==='custom')"));
    await js("$('#resetTerminal').click()");
    await until("reset only custom palette",()=>js("app.S.claudeTerminal==='custom' && Object.entries(TerminalColors.defaults).every(([k,v])=>app.S[k]===v)"));
    await field("claudeTerminal","legacy");
    await js("$('#settings').close()");
    if(await js("[...app.panes.values()].map(p=>p.pid).join(',')")!==colourPids) throw Error("Palette change restarted Claude");
    await until("colored terminal prompts", () => js("[...app.focus.marks.values()].some(m=>m.color === app.S.userColor)"));
    await js("app.apply({claudeTerminal:'native'})");
    await until("remove old decorations",()=>js("[...app.panes.values()].every(p=>p.marks.size===0)"));
    await js("app.apply({claudeTerminal:'legacy'})");
    const headerFits = () => js(`(()=>{
      const box = el=>el.getBoundingClientRect(), middle=b=>b.top+b.height/2;
      const buttons = [...document.querySelectorAll('#bar button')].filter(b=>b.offsetWidth);
      const origin=middle(box($('#more')));
      if (box($('#more')).left>(app.info.platform==='darwin' ? 130 : 12) || buttons.some(b=>Math.abs(middle(box(b))-origin)>1)) return false;
      if (document.body.classList.contains('detached')) return true;
      const head = box(app.active.el.querySelector('.phead'));
      if (head.top!==0 || Math.abs(middle(head)-origin)>1) return false;
      return [...app.active.el.querySelectorAll('.phead')].every(h=>{
        const r=box(h);
        const controls=[...h.querySelectorAll('button,.ptitle')].filter(b=>b.offsetWidth);
        const start=h.closest('.tools-edge') ? box($('#bar')).right : r.left;
        const end=h.closest('.caption-edge') ? innerWidth-parseFloat(document.body.style.getPropertyValue('--caption-width')) : r.right;
        return controls.every(b=>box(b).left>=start-1 && box(b).right<=end+1);
      });
    })()`);
    await until("left sidebar and pane header alignment", headerFits);
    await js("app.apply({sideLeft:false,sideWidth:246})");
    await until("right sidebar and pane header alignment", headerFits);
    if (!await js("$('#stage').getBoundingClientRect().top===0 && ($('#arrange').offsetWidth || $('#bar').dataset.space==='small') && $('#side').getBoundingClientRect().right>=innerWidth-1")) throw Error("Extra workspace title row");
    const baseDpr = await js("devicePixelRatio");
    await js("app.openSettings()");
    for (const scale of [80,125,100]) {
      await js(`(()=>{const s=$('[name=uiScale]'); s.value='${scale}'; s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
      await until("interface zoom "+scale,()=>js(`Math.abs(devicePixelRatio/${baseDpr}-${scale/100})<.02 && app.S.uiScale===${scale}`));
      await until("controls at "+scale+"%",headerFits);
    }
    await js("$('#settings').close()");
    await js("app.apply({sidebar:false})");
    await until("no sidebar header alignment",headerFits);
    await js("app.apply({sidebar:true})");
    await shot("2-two-agents");
    if (!await js("[...app.panes.values()].every(p=>p.comp.el.hidden && p.el.querySelector('.composerToggle').offsetWidth)")) throw Error("Duplicate terminal composer");
    const firstPid = await js("app.focus.pid");
    await js("app.focus.el.querySelector('[data-a=view]').click()");
    await until("formatted chat", () => js("app.focus.chat.visible && app.focus.chat.log.querySelector('.reply pre code') && app.focus.chat.log.querySelector('.toolgroup') && app.focus.chat.log.querySelector('.mine').textContent.includes('say hello')"));
    await shot("2b-chat");
    await js("app.focus.comp.ta.value='Saved draft'; $('.focus .composerToggle').click()");
    if (!await js("app.focus.comp.el.hidden && app.focus.chat.expanded && app.focus.body.contains(document.activeElement) && !app.focus.body.inert")) throw Error("Missing terminal input after hiding composer");
    await js("$('.focus .composerToggle').click()");
    if (!await js("document.activeElement===app.focus.comp.ta && app.focus.comp.ta.value==='Saved draft' && !app.focus.chat.disclosure.disabled && $('.pane:not(.focus) .pcomp').hidden")) throw Error("Composer lost draft or changed another pane");
    await js("app.focus.comp.ta.value=''; app.focus.chat.live(false)");
    await js("app.openSettings(); $('[name=desktopGlass]').click()");
    await until("desktop choice saved",()=>js("hex.init().then(i=>i.settings.desktopGlass)"));
    if (!await js("app.hasBackdrop === app.info.desktopGlass && app.focus.pid === " + firstPid)) throw Error("Unexpected window switch");
    if (glass && process.platform === "win32") {
      await js("$('#settings').close()");
      await until("desktop terminal ready",()=>js("app.focus.term.options.theme.background==='#00000000'"));
      const data = (await cdp("Page.captureScreenshot")).result.data;
      const alpha = await js(`(async()=>{
        const im = new Image(); im.src="data:image/png;base64,${data}"; await im.decode();
        const c = document.createElement("canvas"); c.width=im.width; c.height=im.height;
        const ctx = c.getContext("2d"); ctx.drawImage(im,0,0);
        return ['.focus .chatlog','.pane:not(.focus) .xterm-screen'].map(s=>{
          const b=$(s).getBoundingClientRect();
          return ctx.getImageData(b.x+b.width/2,b.bottom-25,1,1).data[3];
        });
      })()`);
      console.log("  Chat and terminal alpha",alpha);
      if (!alpha.every(a=>a<10)) throw Error("Opaque Chat or terminal");
      await js("app.openSettings()");
    }
    await js("$('[name=desktopGlass]').click(); $('#settings').close()");
    await until("desktop disabled",()=>js("hex.init().then(i=>!i.settings.desktopGlass)"));
    await js("app.chooseBackground('landscape')");
    await js("app.apply({surfaceTransparency:82,videoDim:65,videoBlur:0})");
    await until("Studio landscape",()=>js("$('#bgimage').naturalWidth===1440"));
    await shot("studio-chat");
    await js("window.savedVideo=app.S.videoOn;app.apply({videoOn:false})");
    await js("window.oldLook=(({bgColor,fgColor,errorColor,claudeStyle})=>({bgColor,fgColor,errorColor,claudeStyle}))(app.S);app.apply({claudeStyle:true})");
    if(!await js("codeBlock('- one\\n- two','yaml').querySelectorAll('.removed').length===0 && codeBlock('-a\\n+b','diff').querySelectorAll('.removed,.added').length===2")) throw Error("Diff colours outside diffs");
    await shot("claude-dark");
    await js("app.apply({bgColor:'#0c1f05',fgColor:'#d4ff00',errorColor:'#000000'})");
    if(!await js("document.body.classList.contains('claudeStyle') && app.palette('codex').foreground==='#ece9e0' && getComputedStyle($('.chatlog')).color==='rgb(236, 233, 224)'")) throw Error("Claude colours missing");
    await shot("claude-green");
    await js("app.apply({claudeStyle:false})");
    if(!await js("app.palette('claude').foreground==='#d4ff00' && app.S.errorColor==='#000000'")) throw Error("Lost custom colours");
    await js("app.apply({...window.oldLook,videoOn:window.savedVideo})");
    await js("$('.focus .reader [data-a=terminal]').click()");
    await sleep(800); // the resize makes ConPTY repaint, which would erase text written before it
    await js("new Promise(done => app.focus.term.write('\\r\\n\\x1b[2mDim recap   \\x1b[0m\\x1b[48;2;22;32;15mMarked\\x1b[0m\\r\\n',done))");
    // Compare actual rendered cells, not just the selected preference.
    await js("app.apply({claudeTerminal:'native'})");
    await js("new Promise(done => app.focus.term.write('\\r\\n\\x1b[31mAnsiRed\\x1b[0m \\x1b[38;2;55;166;230mTrueBlue\\x1b[0m\\r\\n',done))");
    const checkText = async (mode, expected) => until(mode+" terminal colours",()=>js('('+((expected)=>{
      const spans = [...document.querySelectorAll(".focus .xterm-rows span")];
      const rgb = text=>spans.filter(el=>el.textContent.includes(text)).some(el=>getComputedStyle(el).color===(text==="AnsiRed"?expected:"rgb(55, 166, 230)"));
      return rgb("AnsiRed") && rgb("TrueBlue");
    }).toString()+')('+JSON.stringify(expected)+')'));
    await checkText("default","rgb(204, 0, 0)");
    await js("app.apply({claudeTerminal:'custom',claude_red:'#ff3180'})");
    await checkText("custom","rgb(255, 49, 128)");
    await js("app.apply({claudeTerminal:'native',...TerminalColors.defaults})");
    await checkText("restored","rgb(204, 0, 0)");
    await js("app.apply({claudeTerminal:'legacy'})");
    await shot("studio-dim");
    await until("transparent dim text and preserved explicit fill", () => js(`(() => {
      const row = [...document.querySelectorAll('.focus .xterm-rows > div')].find(r => r.textContent.includes('Marked'));
      if (!row) return false;
      const text = (selector, bg) => [...row.querySelectorAll(selector)]
        .filter(s => getComputedStyle(s).backgroundColor === bg).map(s => s.textContent).join('');
      return text('.xterm-dim', 'rgba(0, 0, 0, 0)').includes('Dim') && text('span', 'rgb(22, 32, 15)').includes('Marked');
    })()`));
    await js("$('.focus .reader [data-a=chat]').click()");
    await js("app.apply({backgroundType:'video',videoOn:false,videoDim:80,videoBlur:6,surfaceTransparency:76})");
    if (!await js("$('.focus .reader [data-a=chat]').getAttribute('aria-pressed')==='true' && !$('#attention').hidden && !$('.recentLink') && $('#recentToggle').offsetWidth")) throw Error("missing Studio controls");
    await js("$('#recentToggle').click()");
    await until("history only with approval",()=>js("!$('.agent') && !!$('.recentLink') && !!$('.sidehead .review')"));
    await shot("history");
    await js("$('#recentToggle').click()");
    await js("$('.focus .reader [data-a=terminal]').click(); $('.focus .reader [data-a=chat]').click()");
    if (!await js("app.focus.chat.visible && app.focus.pid === " + firstPid)) throw Error("Studio reader changed process: " + await js("JSON.stringify({visible:app.focus?.chat?.visible,title:app.focus?.spec.title,pid:app.focus?.pid,panes:[...app.panes.values()].map(p=>[p.spec.title,p.pid,p.alive,p.chat?.visible])})") + " expected " + firstPid);
    await js("app.focus.chat.toggle.click()");
    if (!await js("!app.focus.chat.visible && app.focus.screenText().includes('Fake answer') && app.focus.pid === " + firstPid)) throw Error("view switch lost process");
    await until("signed out message", () => js("document.querySelector('#lowerBody').textContent.includes('Not signed in')"));
    await js("document.querySelectorAll('.agent')[1].click()");
    if (!await js("app.focus.state === 'approval' && !app.openCard")) throw Error("single click expanded details");
    await js("document.querySelectorAll('.agent')[1].dispatchEvent(new MouseEvent('click',{detail:2}))");
    await until("double click details", () => js("!!document.querySelector('.adetail')"));
    await js("document.querySelectorAll('.agent')[1].dispatchEvent(new KeyboardEvent('keydown',{key:' '})); document.querySelector('.agent').click()");
    await js("$('#attention').click()");
    if (!await js("app.focus.state === 'approval'")) throw Error("review missed approval");
    await js("app.state.usageLog.main=[{t:Date.now()-600000,five:61,week:23}]; app.usageInfo.main={error:'HTTP 429',retryAt:Date.now()+300000}; app.renderSide()");
    if (!await js("document.querySelector('#lowerBody').textContent.includes('61%') && document.querySelector('.usage-status').textContent.includes('last reading') && document.querySelectorAll('.meter.unknown').length >= 2")) throw Error("missing stale or unknown usage");
    await js("app.apply({classic:true})");
    await until("classic agent actions", () => js("getComputedStyle(document.querySelector('.atools')).opacity === '1'"));
    await js("app.apply({classic:false})");
    await js("app.apply({studio:false})");
    if (await js("$('#studioNav').offsetWidth || !$('#newTab').offsetWidth")) throw Error("Compact layout unavailable");
    await js("app.apply({studio:true}); app.renderSide()");
    if (!await js("$('#limits').textContent.includes('61%') && $('#systemTotals').textContent.includes('RAM')")) throw Error("missing Studio totals");
    await js("app.openPalette()"); await shot("3-commands"); await js("document.querySelector('#palette').close()");
    await clickControl('#more');
    await js("document.querySelector('#menu button:last-child').click()");
    await shot("4-settings");
    await js("document.querySelectorAll('#pages button')[1].click()"); await shot("4a-views");
    if (!await js("document.querySelector('#pages button:last-child').click(); document.querySelector('[name=codexFullAccess]').offsetWidth > 0")) throw Error("missing Codex settings");
    await js("document.querySelector('#settings').close()");
    await js("(async () => { for (const pane of [...app.panes.values()]) await app.closePane(pane, false); })()");
    await js("document.querySelector('#options').click(); document.querySelector('#count').value='1'; document.querySelector('#provider').value='codex'; document.querySelector('#provider').dispatchEvent(new Event('change'))");
    await shot("4b-codex");
    await js("document.querySelector('#go').click()");
    await nameAgents("Editor");
    await until("Codex full access", () => js("app.focus.screenText().includes('Fake Codex full access')"));
    await js("$('.focus .composerToggle').click()");
    if (!await js("!app.focus.comp.el.hidden && document.activeElement===app.focus.comp.ta")) throw Error("Codex composer not available");
    await js("app.focus.comp.ta.value='hello grid'; app.focus.comp.send.click()");
    await until("Codex composer reply", () => js("app.focus.screenText().includes('Demo reply: hello grid')"));
    const resize = (width, height) => cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    const small = () => resize(760, 480), large = () => resize(1320, 820);
    if (!await js("!app.focus.chat && app.focus.el.querySelector('[data-a=view]').hidden && !app.focus.body.inert && app.focus.screenText().includes('Demo reply: hello grid')"))
      throw Error("Codex should stay in its interactive terminal without a Chat toggle");
    if (!await js("!new Pane(app,{...app.launchSpec('codex'),view:'chat'}).chat")) throw Error("restored Codex exposed Chat");
    await shot("5-one-large"); await small(); await shot("5-one-small"); await large();
    await js("app.focus.el.querySelector('[data-a=splitR]').click(); document.querySelector('#menu button').click()");
    await nameAgents("Tests");
    await until("mixed workspace", () => js("app.focus.screenText().includes('Fake Claude')"));
    if (await js("app.focus.screenText().includes('hello grid')")) throw Error("message leaked across panes");
    await small(); await shot("6-two-small");
    await js("app.openSettings('Look')");
    await field("claudeTerminal","custom");
    await shot("terminal-small");
    if(!await js("$('#settings').scrollWidth<=$('#settings').clientWidth && $('#terminalSwatches').querySelectorAll('input').length===18")) throw Error("Small palette overflow");
    await field("claudeTerminal","legacy");
    await js("$('#settings').close()");
    await large();
    await js("$('.focus .composerToggle').click()");
    const processes = () => js("Layout.ids(app.active.tree).map(id => app.panes.get(id).pid)");
    const original = await processes();
    await (await import("./background.mjs")).testBackground({js,cdp,shot,until,box});
    if ((await processes()).join() !== original.join()) throw Error("Background restarted an agent");
    await clickControl('#arrange [data-count="4"]');
    await js("document.querySelector('#menu button:last-child').click()");
    await nameAgents("Review", "Docs");
    await until("four mixed panes", () => js("Layout.ids(app.active.tree).map(id=>app.panes.get(id)).filter(p=>p.screenText().includes('Fake')).length === 4"));
    const checkGrid = async () => {
      const ids = await processes();
      await until("grid header alignment", headerFits);
      await until("matching pane numbers", () => js("Array.from(app.active.el.querySelectorAll('.ptitle')).every((t,i)=>t.textContent.startsWith((i+1)+' · ') && t.textContent===document.querySelectorAll('.agent .aname')[i].textContent)"));
      if (!await js("Array.from(app.active.el.querySelectorAll('.pcomp .send')).every(b=>b.getBoundingClientRect().right<=b.closest('.pane').getBoundingClientRect().right)")) throw Error("composer overflow");
      if (new Set(ids).size !== 4 || original.some((pid,i) => ids[i] !== pid)) throw Error("grid restarted a process");
      if (!await js("Array.from(app.active.el.querySelectorAll('.pane')).every(p=>Math.abs(p.offsetWidth*2+5-app.active.el.clientWidth)<=1 && Math.abs(p.offsetHeight*2+5-app.active.el.clientHeight)<=1)")) throw Error("unequal grid");
    };
    await js("hex.write(app.focus.uid, 'approve this\\r')");
    await until("grid approval", () => js("app.focus.state === 'approval'"));
    await shot("7-grid");
    async function dragFirst() {
      const points = await js(`[...document.querySelectorAll(".wsgroup.on .agent")].slice(0,2).map((el,i)=>{
        const r=el.getBoundingClientRect(); return {x:r.left+24,y:r.top+r.height*(i?0.78:0.45)};
      })`);
      const before=await js("Layout.ids(app.active.tree)");
      await cdp("Input.dispatchMouseEvent",{type:"mousePressed",...points[0],button:"left",buttons:1,clickCount:1});
      await cdp("Input.dispatchMouseEvent",{type:"mouseMoved",...points[1],buttons:1});
      await js("app.renderSide()");
      await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",...points[1],button:"left",clickCount:1});
      await until("drag reorder",()=>js("Layout.ids(app.active.tree)[0]==='"+before[1]+"' && !app.dragging"));
      await sleep(80);
    }
    await js("$('#agentsBody').scrollTop=0");
    await dragFirst(); await dragFirst(); await checkGrid();
    await js("app.apply({animations:false})");
    if (!await js("getComputedStyle(app.focus.el.querySelector('.send')).transitionDuration==='0s'")) throw Error("Motion preference ignored");
    if (await js("matchMedia('(hover:hover) and (pointer:fine)').matches")) {
      const inactive = "app.active.el.querySelector('.pane:not(.focus,:hover) .phead .icon')";
      if (!await js("getComputedStyle("+inactive+").opacity==='0'")) throw Error("Inactive controls still visible");
      await js(inactive+".focus()");
      if (!await js("getComputedStyle(document.activeElement).opacity==='1'")) throw Error("Keyboard controls hidden");
      await js("app.focus.focusInput()");
    }
    await js("app.apply({quietHeaders:false})");
    if (!await js("[...app.active.el.querySelectorAll('.phead .icon')].every(b=>Number(getComputedStyle(b).opacity)>0)")) throw Error("Controls not restored");
    await js("app.apply({animations:true,quietHeaders:true})");
    await small(); await shot("8-grid-small"); await checkGrid(); await large();
    await js("app.active.el.querySelectorAll('[data-a=view]').forEach(b=>b.click())");
    await shot("9-live-grid");
    const intact = await processes();
    await js("$('#systemLink').click()");
    await until("System with four agents", () => js("document.querySelectorAll('#lowerBody tbody tr').length===4"));
    await js("app.setLower('usage')");
    await until("usage restored", () => js("!!document.querySelector('#lowerBody .meter')"));
    await js("$('#lowerTabs .studio-only').click()");
    if (!await js("$('#overview').offsetWidth && !$('#lowerBody').offsetWidth")) throw Error("Studio overview did not return");
    await js("document.querySelector('.wslabel').dispatchEvent(new MouseEvent('contextmenu')); document.querySelector('#menu button').click()");
    if (!await js("app.workspaces.length===4 && app.workspaces.every(w=>Layout.ids(w.tree).length===1)")) throw Error("Separate failed");
    if (!await js("[...app.panes.values()].every(p=>p.alive)")) throw Error("Separate stopped an agent");
    await js("const members=[...app.panes.values()]; app.show(app.workspaces[0]); for(const p of members.slice(1).reverse())app.moveInto(p,members[0],'h'); app.applyPreset(4)");
    const merged = await processes();
    if (intact.some(pid=>!merged.includes(pid))) throw Error("Separate changed a PID");
    await js("app.apply({claudeTerminal:'custom',codexFullAccess:false,defaultView:'chat',chatSize:17,expandTools:true})");
    await js("app.open([app.launchSpec('claude')]); void 0");
    await nameAgents("Reader");
    await until("Chat default and size", () => js("app.focus.chat.visible && getComputedStyle(app.focus.chat.log).fontSize === '17px' && app.focus.screenText().includes('Fake Claude')"));
    if(await launchTheme()!=="dark-ansi") throw Error("Custom launch did not request ANSI");
    await js("app.apply({claudeTerminal:'legacy'})");
    await js("app.focus.comp.ta.value='approve this'; app.focus.comp.send.click()");
    await until("approval stays interactive in Chat", () => js("app.focus.state === 'approval' && app.focus.chat.visible && !app.focus.body.inert && app.focus.chat.log.querySelector('details').open"));
    await js("app.apply({defaultView:'terminal'})");
    await js("document.querySelector('#contBtn').click()");
    await nameAgents("Resume");
    await until("Codex resume with normal permissions", () => js("app.focus.screenText().includes('CLI defaults resume')"));
    await js("app.apply({defaultView:'chat'})");
    await js("app.resume(app.sessionList.find(s=>s.id.startsWith('00000000')))");
    await until("restored turns and tool results",()=>js("app.focus.chat.visible && app.focus.chat.log.querySelectorAll('.mine').length===2 && app.focus.chat.log.querySelectorAll('.reply').length===3 && app.focus.chat.log.querySelectorAll('.toolgroup').length===1 && app.focus.chat.log.querySelectorAll('.toolgroup pre').length===2 && app.focus.screenText().includes('Run the checks.')"));
    if(await launchTheme()!=="custom:monolith") throw Error("Legacy theme not restored");
    await shot("10-resumed-chat");
    await js("app.focus.chat.live(false)");
    await shot("review-resumed");
    await js("app.focus.chat.show(false)");
    await until("resumed role colors",()=>js(`(()=>{
      const p=app.focus, b=p.term.buffer.active, marks=[...p.marks.values()];
      const line = text=>Array.from({length:b.length},(_,i)=>b.getLine(i).translateToString(true)).findIndex(s=>s.includes(text));
      const tinted = (row,x)=>marks.find(m=>m.row===row && x>=m.x && x<m.x+m.width);
      const diff=line('+ added'), user=line('Show the next step'), reply=line('Run the checks.');
      return user>=0 && reply>=0 && diff>=0 && tinted(user,0)?.color===app.S.userColor && !tinted(reply,0)
        && !tinted(diff,8) && b.getLine(diff).getCell(8).getFgColor()===0xc97af1;
    })()`));
    await shot("11-resumed-terminal");
    await js("app.focus.chat.show(true); app.focus.comp.ta.value='Follow up'; app.focus.comp.send.click()");
    await until("live reply after resume",()=>js("app.focus.chat.log.querySelectorAll('.reply').length===4 && app.focus.chat.log.textContent.includes('Show the next step')"));
    if (digest() !== originalHash) throw Error("sandbox transcript was modified");
    await js("app.apply({askNames:false,chatSize:14,expandTools:false})");
    await js("app.open(['Homepage','Subtitles','Intro','Scripts'].map(title=>({...app.launchSpec('claude'), title, renamed:true}))); void 0");
    await until("four independent chats",()=>js("app.active.el.querySelectorAll('.reading').length===4 && Layout.ids(app.active.tree).every(id=>app.panes.get(id).screenText().includes('Fake Claude'))"));
    await js("Promise.all(Layout.ids(app.active.tree).map((id,i)=>{const p=app.panes.get(id);p.comp.ta.value=['Check the hero heading','Check subtitle timing','Review the intro','Check the script'][i];return p.submit()}))");
    await until("one-line working status",()=>js("app.active.el.querySelectorAll('.reading:not(.live) .working').length===4 && [...app.active.el.querySelectorAll('.working')].every(n=>n.textContent.includes('Bash'))"));
    await shot("review-working");
    await until("four replies",()=>js("app.active.el.querySelectorAll('.reply').length===4"));
    if (!await js("Layout.ids(app.active.tree).every(id=>{const p=app.panes.get(id);return p.chat.log.querySelectorAll('.mine').length===1 && p.screenText().includes(p.chat.log.querySelector('.mine .prose').textContent)})")) throw Error("composer crossed panes");
    await js("app.renderSide(); document.querySelector('.wsgroup.on').scrollIntoView({block:'nearest'})");
    await shot("12-four-chats");
    await (await import("./boss.mjs")).testBoss({js,shot,until,sleep,data,home});
    await js("app.apply({askNames:true})");
    // Exercise the production shutdown path with the full mixed workspace.
    await js("hex.killAll()");
    await until("agents stopped", () => js("[...app.panes.values()].every((p) => !p.alive)"));
    await js("app.show(app.workspaces[0]); app.focusPane(app.panes.get(Layout.ids(app.active.tree)[1])); app.focus.chat.show(true); app.focus.spec.title='~'; app.focus.spec.renamed=false; app.save()");
    await cdp("Page.reload");
    await until("restored unnamed pane", async () => {
      try { return await js("app.ready && app.focus?.spec.title==='~'"); } catch { return false; }
    });
    await js("app.focusPane(app.focus)");
    await nameAgents("Restored");
    await until("restored mixed grid", async () => {
      try {
        return await js("app.active && app.focus.chat.visible && app.focus.spec.title === 'Restored' && Layout.ids(app.active.tree).map(id=>app.panes.get(id).spec.kind).join() === 'codex,claude,codex,claude' && [...app.panes.values()].every(p=>!p.alive) && app.S.codexFullAccess === false");
      } catch { return false; }
    });
    if (!await js("app.focus.spec.composer===true && !app.focus.comp.el.hidden")) throw Error("Lost pane composer preference on restore");
    }
    if (!process.argv.includes('--boss') && !process.argv.includes('--git') && !process.argv.includes('--speed') && !deep && !measure && !probe) await (await import("./review.mjs")).review({js,cdp,shot,until,sleep});
    if (smoke && !measure && !probe) {
      const ds = await js(`(async()=>{const p=document.querySelector('#provider'),was=p.value;p.value='deepseek';p.onchange({target:p});
        const a=app.launchSpec(),c=app.launchSpec('claude'),r={label:document.querySelector('#go').textContent,ds:[a.kind,a.account,a.model].join(),claude:c.account,listed:app.accounts.includes('deepseek'),still:(await hex.accounts()).includes('deepseek')};
        p.value=was;p.onchange({target:p});return JSON.stringify(r)})()`);
      if (ds !== '{"label":"Start DeepSeek","ds":"claude,deepseek,","claude":"main","listed":false,"still":false}') throw Error("DeepSeek choice: " + ds);
    }
    if (errors.length) throw new Error(`errors in the window:\n${errors.join("\n")}`);
  } catch (e) { if (errors.length) console.error(errors); failed = e; }
  // Only this run's own process tree.
  try { if(child.exitCode!==null || child.signalCode) throw Error("Already exited"); if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill(); } catch {}
  if (failed) { console.error("smoke FAILED:", failed.stack); process.exit(1); }
  console.log("smoke passed, pictures in",path.relative(root, shots));
  process.exit(0);
}
