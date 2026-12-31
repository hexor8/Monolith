const assert = require("assert");
const { describe, context, history } = require("./claude-data");
const L = require("./ui/lib/layout");
const tc = require("./ui/lib/terminal-colors");
assert.equal(tc.keys.length,18);
assert.equal(tc.validate({claudeTerminal:"other"}).claudeTerminal,"native");
for (const mode of ["native","legacy","custom"]) {
  const valid = tc.validate({claudeTerminal:mode,claude_red:"#0123Ab",claude_green:"bad",claude_blue:null});
  assert.equal(valid.claudeTerminal,mode);
  assert.equal(tc.palette(valid).red,"#0123Ab");
  assert.equal(tc.palette(valid).green,tc.defaults.claude_green);
  assert.equal(tc.palette(valid).blue,tc.defaults.claude_blue);
}
const { trees } = require("./lib/resources");
const accounts = require("./lib/accounts");
const { summarize } = require("./lib/hooks");

assert.deepStrictEqual(L.moved([1,2,3],0,2),[2,3,1]);
assert.deepStrictEqual(L.moved([1,2,3],2,0),[3,1,2]);
assert.deepStrictEqual(L.moved([1,2],1,2),[1,2]);
const { valid:validTool } = require("./lib/manager");
assert.ok(validTool("send",{id:"id",task:"Check the result"}));
assert.ok(!validTool("send",{id:"id",task:"foo\rbar"}));
assert.ok(!validTool("start_agent",{folder:"a",kind:"shell",title:"worker",task:"test"}));
assert.ok(!validTool("list_agents",{extra:true}));
assert.ok(!validTool("unknown",{}));
// claude-data
const lines = (...a) => a.map((o) => JSON.stringify(o)).join("\n");
const head = lines({ type: "user", isMeta: true, cwd: "C:\\x", message: { content: "skip" } },
  { type: "user", message: { content: "<command-name>/model</command-name>" } },
  { type: "user", message: { content: [{ type: "text", text: "fix   the\nbug" }] } });
assert.deepStrictEqual(describe(head, ""), { cwd: "C:\\x", title: "fix the bug" });
assert.strictEqual(describe(head, lines({ type: "ai-title", aiTitle: "Bug fix" })).title, "Bug fix");
assert.strictEqual(context("{broken\n" + lines(
  { type: "assistant", message: { model: "m", usage: { input_tokens: 2, cache_read_input_tokens: 100, output_tokens: 8 } } },
  { type: "assistant", isSidechain: true, message: { model: "m", usage: { input_tokens: 999 } } })).tokens, 110);
assert.strictEqual(context(""), null);
assert.ok(Array.isArray(history(require("os").tmpdir()).claude));

// layout
let tree = L.leaf("a");
tree = L.split(tree, "a", "b", "h");
tree = L.split(tree, "b", "c", "h");
assert.deepStrictEqual(L.ids(tree), ["a", "b", "c"]);
assert.deepStrictEqual(tree.sizes, [0.5, 0.25, 0.25]);
tree = L.split(tree, "c", "d", "v");
assert.strictEqual(tree.kids[2].dir, "v");
tree = L.remove(tree, "d");
assert.deepStrictEqual(tree.kids[2], L.leaf("c"));
tree = L.remove(L.remove(tree, "b"), "c");
assert.deepStrictEqual(tree, L.leaf("a"));
for (const n of [1, 2, 3, 4]) { const p = L.preset([..."abcd"].slice(0, n)); assert.ok(L.valid(p)); assert.strictEqual(L.ids(p).length, n); }
assert.deepStrictEqual(L.ids(L.remap(L.preset(["x", "y"]), { x: "1", y: "2" })), ["1", "2"]);
assert.ok(!L.valid({ t: "split", dir: "h", kids: [L.leaf("a")], sizes: [1] }));

// resources: tree sums
const rows = [[10, 1, 100, 0], [11, 10, 50, 0], [12, 11, 25, 0], [20, 1, 999, 0]];
const r = trees(rows, [{ id: "p", pid: 10 }], new Map(rows.map((x) => [x[0], 0])), 1000, 1);
assert.deepStrictEqual([r.p.mem, r.p.count, r.p.cpu], [175, 3, 0]);

// accounts
assert.strictEqual(accounts.list()[0].name, "main");
assert.ok(accounts.NAME.test("work-2") && !accounts.NAME.test("Bad Name") && !accounts.NAME.test("../x"));
{
  const free = () => false, named = (text, ...used) => accounts.nameFor(text, (n) => used.includes(n));
  assert.deepStrictEqual(["Work", "My Work 2", "Jo.Smith@mail.com", "José", "../evil", "", undefined, "काम", "main"].map((t) => named(t)),
    ["work", "my-work-2", "jo-smith", "jose", "evil", "account-2", "account-2", "account-2", "main-2"]);
  assert.deepStrictEqual([named("work", "work", "work-2"), named("", "account-2")], ["work-3", "account-3"]);
  for (const t of ["x".repeat(99), "a".repeat(19) + " b", "-", "@me"]) assert.ok(accounts.NAME.test(accounts.nameFor(t, free)), t);
}
const env = accounts.envFor({ name: "x", dir: "D" }, { CLAUDECODE: "1", CLAUDE_CODE_ENTRYPOINT: "cli", CLAUDE_CODE_GIT_BASH_PATH: "g", PATH: "p" });
assert.deepStrictEqual(env, { CLAUDE_CODE_GIT_BASH_PATH: "g", PATH: "p", CLAUDE_CONFIG_DIR: "D" });

// hooks
const s = summarize({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "npm   test" }, session_id: "s" });
assert.deepStrictEqual([s.event, s.tool, s.arg], ["PreToolUse", "Bash", "npm test"]);

// switching a pane's account copies the conversation, never touching the original
{
  const fs = require("fs"), os = require("os"), path = require("path");
  const { carryTranscript } = require("./lib/ptys");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mono-carry-"));
  const A = { name: "main", dir: path.join(tmp, "a") }, B = { name: "work", dir: path.join(tmp, "b") };
  const id = "11111111-2222-3333-4444-555555555555";
  fs.mkdirSync(path.join(A.dir, "projects", "C--proj"), { recursive: true });
  fs.writeFileSync(path.join(A.dir, "projects", "C--proj", id + ".jsonl"), "{}\n");
  assert.strictEqual(carryTranscript(B, id, [A, B]), "main");
  assert.strictEqual(fs.readFileSync(path.join(B.dir, "projects", "C--proj", id + ".jsonl"), "utf8"), "{}\n");
  assert.ok(fs.existsSync(path.join(A.dir, "projects", "C--proj", id + ".jsonl")));
  assert.strictEqual(carryTranscript(B, id, [A, B]), null); // already there: no second copy
  assert.strictEqual(carryTranscript(B, "99999999-2222-3333-4444-555555555555", [A, B]), null);
  fs.rmSync(tmp, { recursive: true });
}

// wispr: hands-free ("popo") shortcut from Wispr's config, modifiers first; missing config -> null
{
  const fs = require("fs"), os = require("os"), path = require("path");
  const { shortcut } = require("./lib/wispr");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mono-wispr-"));
  fs.mkdirSync(path.join(tmp, "Wispr Flow"));
  fs.writeFileSync(path.join(tmp, "Wispr Flow", "config.json"), JSON.stringify({ prefs: { user: { shortcuts: { "164+83": "ptt", "83+162+91": "popo" } } } }));
  assert.deepStrictEqual(shortcut(tmp), [162, 91, 83]);
  assert.strictEqual(shortcut(path.join(tmp, "none")), null);
  fs.rmSync(tmp, { recursive: true });
}

// Remember only an exact affirmative choice for the same account, path and scope.
{
  const {readTrustChoice} = require("./ui/lib/resume-trust");
  const cwd = "C:\\Test";
  const prompt = ["──────","Trust this folder?",cwd,"This is your home folder, so Yes lasts for this session only.",
    "Files here can run code without asking. Learn more: https://code.claude.com/docs/en/permissions",
    "❯ No, exit","Yes, I trust this folder","enter to confirm · esc to cancel"];
  const first = readTrustChoice(prompt,"main",cwd);
  assert.ok(first && !first.selected);
  assert.notEqual(readTrustChoice(prompt,"work",cwd).key,first.key);
  assert.equal(readTrustChoice(prompt,"main",cwd+"2"),null);
  for (const changed of [["Run this command?", ...prompt], [...prompt,"more text"], prompt.slice(0,-1),
    prompt.map(l=>l.replace("Trust this folder?", "Approve this command?")),
    prompt.map(l=>l.replace("No, exit","No, delete"))]) {
    assert.equal(readTrustChoice(changed,"main",cwd),null);
  }
}
// Long UTF-8 transcripts page backwards without splitting a line or losing tool results.
async function testHistory() {
  const fs = require("fs"), path = require("path"), { page } = require("./lib/transcript");
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "monolith-read-"));
  const file = path.join(tmp, "history.jsonl");
  try {
    const rows = Array.from({length:400}, (_,i) => ({type:i%2 ? "assistant" : "user",
      message:{content:i + " λ " + "x".repeat(i===155 ? 84000 : 390)}}));
    const data = rows.map(r=>JSON.stringify(r)).join("\r\n")+"\r\n";
    fs.writeFileSync(file,data);
    const user = content => ({type:"user",message:{content}});
    const extras = [
      {...user("metadata"),isMeta:true}, {...user("summary"),isCompactSummary:true,isMeta:true},
      ...["<command-name>/help", "<local-command-stdout>output", "<system-reminder>system",
        "<task-notification>event", "[Request interrupted by user for tool use]"].map(user),
      user([{type:"image"},{type:"text",text:"inspect"}]),
      {type:"assistant",message:{content:[{type:"tool_use",name:"Read"}]}},
      user([{type:"tool_result",content:"x".repeat(98000)}])
    ];
    const fixture = data + extras.map(e=>JSON.stringify(e)).join("\n");
    fs.writeFileSync(file,fixture);
    const first = (await page(file)).items;
    assert.deepEqual(first.filter(i=>i.role==="user" && !i.text.includes(" λ ")).map(i=>i.text),["[image]","inspect"]);
    assert.equal(first.filter(i=>i.role==="compact").length,1);
    assert.equal(first.filter(i=>["user","assistant"].includes(i.role)&&!i.attachment).length,20);
    assert.equal(first.filter(i=>i.role==="tool").length,2);
    assert.equal(fs.readFileSync(file,"utf8"),fixture);
    fs.writeFileSync(file,data);
    const {follow} = require("./lib/transcript");
    const record = JSON.stringify({type:"assistant",message:{content:"λ"}});
    fs.appendFileSync(file,record);
    const offset = Buffer.byteLength(data);
    const partial = await follow(file,offset,fs.statSync(file).size);
    assert.equal(partial.offset,offset);
    fs.appendFileSync(file,"\n");
    const complete = await follow(file,offset,fs.statSync(file).size);
    assert.equal(complete.replies[0].text,"λ");
    assert.equal(complete.offset,fs.statSync(file).size);
    fs.writeFileSync(file,data);
    const all = [];
    let cursor;
    do {
      const result = await page(file,cursor);
      if (cursor) assert.ok(result.older < cursor);
      all.unshift(...result.items);
      cursor = result.older;
    } while (cursor);
    assert.deepStrictEqual(all.map(r=>[r.role,r.text]),rows.map(r=>[r.type,r.message.content]));
    assert.strictEqual(fs.readFileSync(file,"utf8"),data);
  } finally { fs.unlinkSync(file); fs.rmdirSync(tmp); }
}
// Exercise the exact release archive and provenance checks without installing.
if (require("node:fs").existsSync(".git")) {
  require("node:child_process").execFileSync(process.execPath,["tools/release.mjs","--check"],{windowsHide:true});
} else {
  assert.match(require("node:fs").readFileSync("RELEASE-COMMIT.txt","utf8").trim(),/^[a-f0-9]{40,64}$/);
}
async function testUsageCache() {
  const fs = require("node:fs"), {usage} = require("./claude-data");
  const read = fs.readFileSync, request = global.fetch;
  const {sharedUsage} = require("./claude-data");
  const path = require("node:path");
  const file = path.join(__dirname,".sandbox","cache-test","accounts_cache.json");
  fs.mkdirSync(path.dirname(file),{recursive:true});
  assert.equal(sharedUsage("main",file+".absent"),null);
  fs.writeFileSync(file,"{");
  assert.equal(sharedUsage("main",file),null);
  const window = {utilization:34,resets_at:new Date(Date.now()+600000).toISOString(),extra:"drop"};
  const row = {at:Date.now()/1000,data:{five_hour:window,seven_day:window}};
  const saveRow = () => fs.writeFileSync(file,JSON.stringify({acc2:row}));
  saveRow();
  assert.deepEqual(sharedUsage("main",file).five,{utilization:34,resets_at:window.resets_at});
  assert.equal(sharedUsage("acc1",file),null);
  row.at -= 200; saveRow(); assert.equal(sharedUsage("main",file),null);
  row.at += 200; window.resets_at = new Date(0).toISOString(); saveRow();
  assert.equal(sharedUsage("main",file),null);
  let signedIn = false, calls = 0;
  try {
    window.resets_at=new Date(Date.now()+600000).toISOString();
    fs.readFileSync = () => JSON.stringify({acc2:row});
    global.fetch = async()=>{throw Error("Unexpected network call");};
    assert.equal((await usage("fixture",true,"main")).five.utilization,34);
    // Pure in-memory account. No credential file, login or remote requests.
    fs.readFileSync = () => JSON.stringify(signedIn ? {claudeAiOauth:{accessToken:"fake"}} : {});
    global.fetch = async () => ++calls===1 ? {ok:true,json:async()=>({five_hour:{utilization:18}})} : {ok:false,status:429};
    assert.equal((await usage("fake",true)).error,"Not signed in");
    signedIn = true;
    assert.equal((await usage("fake",true)).five?.utilization,18,"refresh after sign-in");
    await usage("fake",true);
    assert.equal(calls,1,"three-minute wait");
    const limited = await usage("limited",true);
    assert.ok(limited.retryAt > Date.now()+280000);
    await usage("limited",true);
    assert.equal(calls,2,"429 back-off");
  } finally { fs.readFileSync = read; global.fetch = request; }
}

{
  const oc=require("./lib/opencode");
  const spec=oc.options({model:"test/example-free"});
  assert.deepStrictEqual(spec.args,["mini","--standalone","--session",spec.session,"--model","test/example-free"]);
  for(const bad of ['x/&','x/"','x/%PATH%','x/y\nz'])assert.throws(()=>oc.options({model:bad}));
  for(const good of ["openrouter/anthropic/claude-x","cloudflare/@cf/meta/llama","a/b:free"])assert.ok(oc.options({model:good}));
  assert.throws(()=>oc.options({resume:"wrong"}));
  assert.notStrictEqual(oc.config({key:"one"}),oc.config({key:"two"}));
}

{
  const {normalize}=require("./lib/usage");
  assert.equal(normalize("codex",{}).limits.length,0);
  assert.ok(normalize("opencode",{}).error);
  assert.equal(normalize("claude",{at:12}).at,12);
  const source=require("fs").readFileSync(require.resolve("./lib/usage"),"utf8");
  assert.deepStrictEqual(source.match(/account\/[\w/]+/g),["account/rateLimits/read","account/usage/read"]);
}
{
  const choose=require("./ui/lib/dictation");
  for(const platform of ["win32","darwin","linux"]){
    const system={win32:"Windows voice typing",darwin:"Apple Dictation"}[platform]||"";
    assert.equal(choose(platform,"system",true),system);
    assert.equal(choose(platform,"auto",false),system);
    assert.equal(choose(platform,"auto",true),system?"Wispr Flow":"");
    assert.equal(choose(platform,"wispr",false),"");
    assert.equal(choose(platform,"off",true),"");
  }
}
{
  const keys=require("./ui/lib/keys");
  assert.ok(!keys.primary({ctrlKey:true,metaKey:false},"darwin"));
  assert.ok(keys.primary({ctrlKey:false,metaKey:true},"darwin"));
  assert.equal(keys.label("Ctrl+K","darwin"),"⌘+K");
  assert.equal(keys.label("Ctrl+K","linux"),"Ctrl+K");
}
testUsageCache().then(testHistory).then(()=>console.log("tests passed")).catch(e=>{console.error(e); process.exitCode=1;});
