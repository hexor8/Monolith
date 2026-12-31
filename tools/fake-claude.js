// Stand-in for Claude Code, used only by tools/sandbox.mjs: no login, no network, no usage spent.
// It sends the same hook events as the real one, so agent states can be tested. Say "limit", "approve" or "fail" to get that state.
const fs = require("fs"), readline = require("readline");
const args = process.argv.slice(2), opt = (n) => args[args.indexOf(n) + 1];
if (args[0] === "auth" && args[1] === "login") { require("node:fs").writeFileSync(require("node:path").join(process.env.CLAUDE_CONFIG_DIR, ".credentials.json"), "{}"); process.exit(0); }
if (args[0] === "auth") { console.log(JSON.stringify({ loggedIn: true, subscriptionType: "pro" })); process.exit(0); }
const id = args.includes("--session-id") ? opt("--session-id") : args.includes("--resume") ? opt("--resume") : "";
const hooks = args.includes("--settings") ? JSON.parse(fs.readFileSync(opt("--settings"), "utf8")).hooks : {};
const hook = (name, extra = {}) => {
  const url = hooks[name]?.[0].hooks[0].url;
  return url && fetch(url, { method: "POST", body: JSON.stringify({ hook_event_name: name, session_id: id, cwd: process.cwd(), ...extra }) }).catch(() => {});
};
// Exercise the same authenticated HTTP transport Claude receives, without a real profile.
let rpc;
if(args.includes("--mcp-config")) (async()=>{
  const config=JSON.parse(fs.readFileSync(opt("--mcp-config"),"utf8")).mcpServers.monolith;
  const call=async(method,params={})=>{
    const response=await fetch(config.url,{method:"POST",headers:{"Content-Type":"application/json",
      Authorization:config.headers.Authorization.replace(/\$\{(MONOLITH_\w+_KEY)\}/,(_,k)=>process.env[k])},
      body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});
    return (await response.json()).result;
  };
  rpc=async(name,args)=>JSON.parse((await call("tools/call",{name,arguments:args})).content[0].text);
  if((await fetch(config.url)).status!==403) throw Error("Authorization");
  await call("initialize",{protocolVersion:"2025-06-18"});
  const names=(await call("tools/list")).tools.map(t=>t.name);
  if(process.env.MONOLITH_TEAM_KEY){
    if(names.join()!=="list_team,message")throw Error("Team tools");
    return;
  }
  if(names.join()!=="list_agents,start_agent,send,read,show,stop,close")throw Error("Tools");
  const result=await call("tools/call",{name:"list_agents",arguments:{}});
  if(!JSON.parse(result.content[0].text).boss)throw Error("No boss");
  console.log("Manager bridge connected"); rl.prompt();
})().catch(e=>console.log("Bridge problem",e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Reserved smoke fixture. This never launches a tool or records real trust.
if (process.env.MONOLITH_FAKE_TRUST && args.includes("--resume") && id==="00000003-1111-4222-8333-444444444444") {
  let selected = false, confirmed = false;
  const render = () => process.stdout.write("\x1b[2J\x1b[H"+[
    "─".repeat(36),"Trust this folder?",process.cwd(),
    "Files here can run code without asking. Learn more: https://code.claude.com/docs/en/permissions",
    (selected?"  ":"❯ ")+"No, exit",(selected?"❯ ":"  ")+"Yes, I trust this folder",
    "enter to confirm · esc to cancel"
  ].join("\n"));
  process.stdin.setRawMode(true);
  process.stdin.on("data", chunk=>{
    const data = chunk.toString();
    if (confirmed) return console.log("\nUnexpected second input");
    if (data.includes("\r")) {
      confirmed=true;
      console.log(selected ? "\nFake resume complete\nAllow tool? Yes or no" : "\nIncorrect selection");
    } else if (data.includes("\x1b[B")) { selected=true; render(); }
  });
  render();
  return;
}
console.log("\x1b[38;2;250;178;131m* Fake Claude\x1b[0m (sandbox, not the real one)\n");
if (args.includes("--resume")) {
  const path = require("node:path");
  const file = path.join(process.env.HOME, ".claude", "projects", process.cwd().replace(/[^a-zA-Z0-9]/g,"-"), id + ".jsonl");
  for (const line of fs.readFileSync(file,"utf8").trim().split("\n")) {
    const entry = JSON.parse(line);
    const content = entry.message.content;
    if (typeof content === "string") console.log(entry.type === "user" ? "\x1b[48;2;22;32;15m" + content + "\x1b[0m" : content);
    else for (const block of content) {
      if (block.type==="tool_use") console.log("Read " + block.input.file_path);
      if (block.type==="tool_result") console.log("\x1b[38;2;29;190;224m" + block.content + "\x1b[0m");
      if (block.type==="text") console.log(block.text);
    }
  }
  console.log("+ added \x1b[38;2;201;122;241mkeyword\x1b[0m");
}
let interrupted=0;
const rl=require("./fake-input.cjs")(()=>{ interrupted++;console.log("\nInterrupted");rl.prompt(); });
rl.prompt();
rl.on("line", async (raw) => {
  const turn=interrupted;
  raw=rl.expand(raw);
  const text = raw.replace(/\x1b\[20[01]~/g, "").trim();
  if (text.includes("DispatchTiming")) fs.appendFileSync(require("path").join(process.env.MONOLITH_DATA,"timing.log"),Date.now()+" "+text+"\n");
  if (!text) return rl.prompt();
  if (text === "/model") { console.log("Model menu"); return rl.prompt(); }
  if(process.env.MONOLITH_FAKE_TRUST)fs.appendFileSync(require("path").join(process.env.MONOLITH_DATA,"commands.jsonl"),JSON.stringify({id,text:raw})+"\n");
  await hook("UserPromptSubmit", { prompt: text });
  await hook("PreToolUse", { tool_name: "Bash", tool_input: { command: "npm test" } });
  if (text === "Between tools") {
    // Like a real one with an MCP server: a child that isn't a shell and must not block Sleep.
    require("child_process").spawn(process.execPath,["-e","process.stdin.resume().on('end',()=>process.exit())"],{cwd:require("path").dirname(process.execPath),stdio:["pipe","ignore","ignore"],windowsHide:true});
    const path = require("node:path");
    const file = path.join(process.env.HOME, ".claude", "projects", process.cwd().replace(/[^a-zA-Z0-9]/g,"-"), id + ".jsonl");
    fs.mkdirSync(path.dirname(file),{recursive:true});
    const add = content => fs.appendFileSync(file,JSON.stringify({type:"assistant",message:{content}})+"\n");
    add("First observation");
    await hook("PostToolUse");
    await wait(100);
    await hook("PreToolUse",{tool_name:"Read"});
    add("Second observation");
    await hook("PostToolUse");
    add("Final reply");
    await hook("Stop",{last_assistant_message:"Final reply"});
    return rl.prompt();
  }
  if(text.startsWith("Hold open"))return;
  if(text.startsWith("Message ")){
    const [,to,...words]=text.split(" ");
    console.log(JSON.stringify(await rpc("message",{id:to,text:words.join(" ")})));
  }
  if(text.startsWith("MONOLITH_RESULTS")){
    await hook("Stop",{last_assistant_message:"Results relayed."});rl.prompt();return;
  }
  await wait(/^Turn #/.test(text) ? 25 : /^(Check the hero|Check subtitle|Review the intro|Check the script)/.test(text) ? 1500 : 600);
  if(turn!==interrupted)return;
  if (/approve/i.test(text)) { await hook("PermissionRequest", { tool_name: "Bash", tool_input: { command: "npm test" } }); console.log("Do you want to run npm test? (type anything)"); return rl.prompt(); }
  if (/limit/i.test(text)) { console.log("You've hit your limit · resets 10pm"); await hook("StopFailure", { error: "rate_limit: You've hit your limit · resets 10pm" }); return rl.prompt(); }
  if (/fail/i.test(text)) { await hook("StopFailure", { error: "api_error: made-up failure" }); return rl.prompt(); }
  await hook("PostToolUse", { tool_name: "Bash", tool_input: { command: "npm test" } });
  console.log(`\x1b[38;2;250;178;131m*\x1b[0m Fake answer to: ${text}\n`);
  const replies = {
    "Check the hero heading": "The heading wraps after **two lines**. The call to action is visible.\n\nTry a narrower viewport before publishing.",
    "Check subtitle timing": "The first cue starts at `00:01.200`.\n\n**Two cues** overlap near the end. Shorten the outgoing caption first.",
    "Review the intro": "The intro has a short silent lead.\n\n```js\nconst start = 12;\n```\n\nPreview from that frame.",
    "Check the script": "The draft has **three sections**. The last paragraph repeats the opening.\n\nSee `script.md` for the ending."
  };
  await hook("Stop", { last_assistant_message: replies[text] || "Updated **the greeting** in `hello.js`.\n\n```js\nconst message = \"Hello\";\n```\n\nThe check passed." });
  rl.prompt();
});
rl.on("close", () => process.exit(0));
