// Strict stand-in so smoke tests catch Claude options leaking into Codex.
const args = process.argv.slice(2);
// Sign-in per CODEX_HOME, like the real one: `login` writes auth.json, `login status` looks for it.
if (args[0] === "login") {
  const fs = require("node:fs"), auth = require("node:path").join(process.env.CODEX_HOME, "auth.json");
  if (args[1] === "status") { const on = fs.existsSync(auth); console.error(on ? "Logged in using ChatGPT" : "Not logged in"); process.exit(on ? 0 : 1); }
  fs.mkdirSync(process.env.CODEX_HOME, { recursive: true });
  fs.writeFileSync(auth, "{}");
  console.log("Successfully logged in");
  process.exit(0);
}
if(args[0]==="app-server"){
  const team=require("node:path").basename(process.env.CODEX_HOME)===".codex-team";
  require("node:readline").createInterface({input:process.stdin}).on("line",s=>{
    const {id,method}=JSON.parse(s);
    if(method==="initialized")return;
    if(!["initialize","account/rateLimits/read","account/usage/read"].includes(method))process.exit(10);
    const result=id===2?{rateLimits:{primary:{windowDurationMins:90,usedPercent:team?68:12}}}:id===3?{summary:{lifetimeTokens:team?500:100}}:{};
    console.log(JSON.stringify({id,result}));
  });
  return;
}
let notify;
while(args[0]==="-c" || args[0]==="-m"){
  args.shift();
  const value=args.shift();
  if(value.startsWith("notify="))notify=[...value.matchAll(/'([^']+)'/g)].map(m=>m[1]);
}
const resume = args[0] === "resume" && args.shift();
const full = args[0] === "--dangerously-bypass-approvals-and-sandbox" && args.shift();
if (args.length || process.env.CLAUDE_CONFIG_DIR) process.exit(2);
console.log("Fake Codex", full ? "full access" : "CLI defaults", resume || "", "home " + require("node:path").basename(process.env.CODEX_HOME));
const rl = require("./fake-input.cjs")(()=>{console.log("\x1b[1A\r\x1b[2KInterrupted");rl.prompt();});
rl.on("line",raw=>{
  const line=rl.expand(raw);
  if(process.env.MONOLITH_FAKE_TRUST)require("fs").appendFileSync(require("path").join(process.env.MONOLITH_DATA,"commands.jsonl"),JSON.stringify({id:process.env.MONOLITH_PANE,text:line})+"\n");
  if(line==="Simulate quota")console.log("You have hit your usage limit. Reset pending.");
  else if(line.startsWith("Hold open")){console.log("Working (esc to interrupt)");return;}
  else{
    console.log("Demo reply:",line);
    if(notify)require("child_process").execFile(notify[0],[...notify.slice(1),JSON.stringify({
      type:"agent-turn-complete","turn-id":require("crypto").randomUUID(),"last-assistant-message":"Demo reply: "+line
    })],{windowsHide:true},()=>{});
  }
  rl.prompt();
});
rl.prompt();
