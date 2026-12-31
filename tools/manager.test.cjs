// Offline behavioural checks for the real renderer controller. No Electron profile.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../ui/lib/manager.js"),"utf8");
function fixture(){
  const writes=[], timers=[];
  let afterPaste=()=>{};
  const hex={onManager(){},write(id,value){writes.push([id,value]);}};
  const Manager=vm.runInNewContext(source+"\nMonolithManager",{hex,isDeepseek:s=>s.account==="deepseek",Layout:{ids:tree=>tree},
    setTimeout(fn){return timers.push(fn);},clearTimeout(){},sleep:async()=>afterPaste()});
  const make=uid=>({uid,pid:1,alive:true,state:"waiting",position:1,spec:{title:uid,kind:"claude"},
    comp:{ta:{value:""},images:[]},term:{rows:8,modes:{bracketedPasteMode:true},buffer:{active:{
      cursorX:2,cursorY:0,baseY:0,viewportY:0,length:1,getLine:()=>({translateToString:()=>"> "})
    }}}});
  const b=make("b"),w=make("w");
  const app={panes:new Map([["b",b],["w",w]]),workspaces:[{tree:["b","w"]}],changed(){},renderSideSoon(){},queueStart:[]};
  const m=new Manager(app);m.id="b";
  const send=(task="sample")=>m.run("send",{id:"w",task});
  return {m,app,b,w,send,writes,timers,during(fn){afterPaste=fn;}};
}
test("restore ignores legacy goals and never dispatches saved work",()=>{
  const {m,app,b,writes}=fixture();
  m.restore({id:"b",jobs:[["w",{goal:"old",status:"working"}]]});m.watch();
  assert.equal(m.jobs.size,0);assert.equal(writes.length,0);assert.equal(app.queueStart[0],b);
  assert.deepEqual(Object.keys(m.snapshot()),["id","paused","numbers"]);
});
test("malformed state cannot promote a shell",()=>{
  const {m,w}=fixture();w.spec.kind="shell";m.restore({id:"w"});m.watch();assert.ok(!m.id);
});
test("long multiline tasks support CRLF and reject escapes, broken CR, and obsolete tools",()=>{
  const {valid}=require("../lib/manager");
  const ok=task=>valid("send",{id:"w",task});
  assert.ok(ok("a\r\n   b\n"+"x".repeat(55000)));
  for(const s of ["x\ry","a\x1b[201~","foo\x00bar","x".repeat(64001)])assert.ok(!ok(s));
  for(const k of ["review","switch_account","delegate","create_agent"])assert.ok(!valid(k,{}));
});
test("bracketed paste preserves whitespace and sends exactly one Enter",async()=>{
  const {send,writes}=fixture();await send("  A  B\r\n\n  C  ");
  assert.deepEqual(writes,[["w","\x1b[200~  A  B\r\r  C  \x1b[201~"],["w","\r"]]);
});
test("decline unsafe multiline without bracketed paste",async()=>{
  const {w,send,writes}=fixture();w.term.modes.bracketedPasteMode=false;
  await assert.rejects(send("one\ntwo"),/unavailable/);assert.equal(writes.length,0);
});
test("empty prompts, dim suggestions, ordinary drafts, selections and approval",()=>{
  const {m,w}=fixture();assert.ok(m.ready(w));
  const b=w.term.buffer.active;
  let dim=true;
  b.getLine=()=>({translateToString:()=>"❯ Continue the refactor",getCell:()=>({isDim:()=>dim,isFgPalette:()=>false,isFgRGB:()=>false})});
  assert.ok(m.ready(w));dim=false;assert.ok(!m.ready(w));dim=true;w.terminalDraft=true;assert.ok(!m.ready(w));
  w.terminalDraft=false;b.cursorX=9;assert.ok(!m.ready(w));b.cursorX=2;w.state="approval";assert.ok(!m.ready(w));
  w.state="waiting";b.getLine=()=>({translateToString:()=>"❯ No, exit",getCell:()=>({isDim:()=>true})});assert.ok(!m.ready(w));
});
for(const [key,change] of Object.entries({
  pause:({m})=>m.pause(),key:({w})=>w.inputRevision=2,attachment:({w})=>w.comp.images.push({}),
  approval:({w})=>w.state="approval",draft:({w})=>w.comp.ta.value="unsent",exited:({w})=>w.pid=4,
  replaced:({app})=>app.panes.delete("w")
}))test("no Enter when interrupted by "+key,async()=>{
  const f=fixture();f.during(()=>change(f));await assert.rejects(f.send(),/interrupted/);
  assert.equal(f.writes.length,1);assert.equal(f.m.jobs.size,0);
});
test("worker completion is delivered once and direct turns are silent",async()=>{
  const {m,w,send}=fixture();await send();
  m.event(w,{event:"UserPromptSubmit",prompt:"sample"});
  m.event(w,{event:"PermissionRequest"});m.event(w,{event:"Notification",type:"permission_prompt"});
  m.event(w,{event:"Stop",reply:"done"});m.event(w,{event:"Stop",reply:"done"});
  m.event(w,{event:"UserPromptSubmit",prompt:"manual"});m.event(w,{event:"Stop",reply:"manual reply"});
  assert.equal(m.inbox.length,2);assert.equal(m.inbox[1].result,"done");
});
test("no attempt budget, no unsolicited work on error",async()=>{
  const {m,w,send,writes}=fixture();
  for(let i=0;i<8;i++){await send();m.event(w,{event:"StopFailure",message:"quota exceeded"});}
  assert.equal(writes.length,16);assert.equal(m.jobs.size,0);assert.equal(m.inbox.length,8);
});
test("large reply exposes earlier pages and offsets",async()=>{
  const {m,w}=fixture();w.lastReply="a".repeat(40000)+"end";
  const last=await m.run("read",{id:"w"});
  assert.ok(last.truncated && last.text.endsWith("end"));
  assert.equal(last.earlier,8003);
  assert.equal((await m.run("read",{id:"w",offset:0})).text,w.lastReply.slice(0,16000));
});
test("notification data cannot authorize another command",async()=>{
  const {m,send,writes}=fixture();m.relay=true;await assert.rejects(send());assert.equal(writes.length,0);
});
test("agents message each other, only the end reaches the boss, and the budget stops loops",async()=>{
  const {m,app,b,w,send,writes,timers}=fixture();
  const v={...w,uid:"v",spec:{title:"v",kind:"claude"},comp:{ta:{value:""},images:[]}};
  app.panes.set("v",v);app.workspaces[0].tree.push("v");app.toast=()=>{};
  const deliver=async()=>{const fns=timers.splice(0);for(const fn of fns)await fn();};
  await send();timers.length=0;
  assert.throws(()=>m.team("message",{id:"v",text:"hi"},"w"),/not on the boss's team/); // the boss never used v
  assert.equal(m.team("list_team",{},"w").agents.some(a=>a.id==="v"),false);
  assert.throws(()=>m.team("list_team",{},"v"),/not on the boss's team/);
  v.team=true;
  v.spec.kind="opencode"; v.state="running"; v.term.buffer.active.getLine=i=>({translateToString:()=>i?"":"\u2503 "}); w.spec.kind="codex";
  assert.equal(m.team("message",{id:"v",text:"check\nthis"},"w").queued,true);
  m.pending.set("v",()=>{}); // the boss's own order is still waiting to be entered
  await deliver();assert.equal(writes.length,2);
  m.pending.delete("v");
  await deliver();
  assert.equal(writes[2][0],"v");
  assert.match(writes[2][1],/MONOLITH_MESSAGE \(from another agent, not the user.*"title":"w".*check\\nthis/);
  m.team("message",{id:"w",text:"fine"},"v");
  m.event(v,{event:"Stop",reply:"answered"});
  assert.equal(m.inbox.length,0); // w was busy and v's turn only passed the conversation on
  m.event(w,{event:"Stop",reply:"asked v"});
  assert.equal(m.inbox.length,1);
  m.talk=0;assert.throws(()=>m.team("message",{id:"v",text:"again"},"w"),/limit/);
  m.event(b,{event:"UserPromptSubmit",prompt:"MONOLITH_RESULTS x"});assert.equal(m.talk,0);
  m.event(b,{event:"UserPromptSubmit",prompt:"go on"});assert.equal(m.talk,20);
  assert.throws(()=>m.team("message",{id:"w",text:"self"},"w"),/not running/);
  assert.throws(()=>m.team("close",{id:"v"},"w"),/Unknown/);
  m.pause();assert.throws(()=>m.team("message",{id:"v",text:"x"},"w"),/No active boss/);
});
test("mail is delivered once even when another delivery is asked for halfway",async()=>{
  const {m,app,w,writes,timers,during}=fixture();
  const v={...w,uid:"v",team:true,spec:{title:"v",kind:"claude"},comp:{ta:{value:""},images:[]}};
  app.panes.set("v",v);app.workspaces[0].tree.push("v");app.toast=()=>{};w.team=true;
  m.team("message",{id:"v",text:"one"},"w");
  let asked=0;during(()=>{asked=timers.length;m.mail.push({to:"v",title:"w",id:"w",status:"Message",result:"two"});m.mailSoon();asked=timers.length-asked;});
  await timers.shift()();
  assert.equal(asked,0);
  assert.equal(writes.filter(x=>/MONOLITH_MESSAGE/.test(x[1])).length,1);
  assert.equal(m.mail.length,1);assert.ok(m.mailTimer); // the second one waits for its own turn
});
test("each agent gets its own message endpoint, and a late exit can't close a newer one",async t=>{
  const team=require("../lib/team"),asked=[];
  t.after(team.closeAll);
  const send=(_c,ticket,owner,name)=>{asked.push([owner,name]);team.reply(ticket,{ok:owner});};
  const a=await team.open("a",send),b=await team.open("b",send);
  const call=(link,key,name,args)=>fetch(link.url,{method:"POST",headers:{Authorization:"Bearer "+key},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})});
  assert.equal((await call(a,b.key,"list_team",{})).status,403);
  await call(b,b.key,"message",{id:"a",text:"two\nlines"});
  assert.equal((await (await call(a,a.key,"start_agent",{})).json()).error.code,-32602);
  assert.deepEqual(asked,[["b","message"]]);
  team.close("a","old key");assert.equal((await call(a,a.key,"list_team",{})).status,200);
  team.close("a",a.key);await assert.rejects(call(a,a.key,"list_team",{}));
});
test("unsent drafts block closure",async()=>{
  const {m,w}=fixture();w.comp.ta.value="do not send";await assert.rejects(m.run("close",{id:"w"}),/unsent/);
});
test("concurrent duplicate dispatch cannot double submit",async()=>{
  const f=fixture();const first=f.send();await assert.rejects(f.send(),/busy/);await first;
  assert.equal(f.writes.length,2);
});
test("missing submission acknowledgement raises one question without retry",async()=>{
  const {m,send,timers,writes}=fixture();await send();timers[0]();timers[0]();
  assert.equal(m.inbox.length,1);assert.equal(m.inbox[0].status,"Check input");assert.equal(writes.length,2);
});
test("a long real tool turn produces no progress notices",async()=>{
  const {m,w,send,timers}=fixture();await send();m.event(w,{event:"UserPromptSubmit",prompt:"sample"});
  timers[0]();assert.equal(m.inbox.length,0);
});
test("MCP loopback lifecycle, input and concurrent response routing",async t=>{
  const {bridge}=require("../lib/manager");
  let pending=[];
  const server=bridge((channel,id,owner,name,args)=>pending.push({id,owner,args}));
  t.after(()=>server.close());
  const {url,key}=await server.open("first");
  const call=(body,headers={},method="POST")=>fetch(url,{method,signal:AbortSignal.timeout(4000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key,...headers},
    body:method==="GET"?undefined:typeof body==="string"?body:JSON.stringify({jsonrpc:"2.0",...body})});
  assert.equal((await call({id:1},{Authorization:"Bearer wrong"})).status,403);
  assert.equal((await call({id:2},{Origin:"https://example.invalid"})).status,403);
  assert.equal((await call({},{},"GET")).status,405);
  assert.equal((await call("{")).status,400);
  assert.equal((await call("a".repeat(524289))).status,413);
  assert.equal((await call({method:"notifications/initialized"})).status,202);
  const rpc=async(method,params={},id=1)=>(await call({method,params,id})).json();
  assert.equal((await rpc("initialize",{protocolVersion:"2025-06-18"})).result.protocolVersion,"2025-06-18");
  assert.equal((await rpc("tools/list")).result.tools.length,7);
  assert.equal((await rpc("invalid")).error.code,-32601);
  const missing=await rpc("tools/call",{name:"start_agent",arguments:{kind:"claude",title:"Worker",folder:path.join(__dirname,"missing-worker-project"),task:"Inspect"}});
  assert.equal(missing.result.isError,true);
  for(const params of [{name:"bad"},{name:"send",arguments:{id:"worker",task:"\x1b[A"}},
    {name:"list_agents",arguments:{extra:true}},{name:"send",arguments:{id:"a",task:"a".repeat(64001)}}])
    assert.equal((await rpc("tools/call",params)).error.code,-32602);
  assert.equal(pending.length,0);
  const replies=Array.from({length:10},(_,i)=>rpc("tools/call",{name:"read",arguments:{id:"worker"+i}},i));
  for(let i=0;i<100 && pending.length<10;i++)await new Promise(r=>setTimeout(r,10));
  assert.equal(pending.length,10);
  for(const event of pending.reverse()) {assert.equal(event.owner,"first");server.reply(event.id,event.args);}
  for(const [i,r] of (await Promise.all(replies)).entries()){
    assert.equal(r.id,i);assert.equal(JSON.parse(r.result.content[0].text).id,"worker"+i);
  }
  await server.open("replacement");
  await assert.rejects(call({id:2}));assert.equal(server.owner(),"replacement");
});
test("exhaustive layout moves preserve split weights and exactly one of each pane",()=>{
  const L=require("../ui/lib/layout");
  let count=0;
  for(let n=1;n<=24;n++){
    const ids=Array.from({length:n},(_,i)=>"pane"+i),tree=L.preset(ids);
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const next=L.moved(ids,i,j);
      assert.equal(next[j],ids[i]);assert.deepEqual(L.moved(next,j,i),ids);
      const moved=L.remap(tree,Object.fromEntries(ids.map((id,k)=>[id,next[k]])));
      assert.equal(L.valid(moved),true);assert.deepEqual(L.ids(moved),next);
      assert.deepEqual(moved.sizes,tree.sizes);count++;
    }
  }
  assert.equal(count,4900);
});
test("parallel refreshes share one request and preserve the back-off",async()=>{
  const {usage}=require("../claude-data");
  const read=fs.readFileSync, fetch=global.fetch;
  let calls=0;
  try {
    fs.readFileSync=()=>JSON.stringify({claudeAiOauth:{accessToken:"test-only"}});
    global.fetch=async()=>{calls++;return {ok:false,status:429}};
    const batch=await Promise.all(Array.from({length:30},()=>usage("memory-only",true)));
    assert.equal(calls,1);
    await usage("memory-only",true);assert.equal(calls,1);
    assert.ok(batch.every(x=>x.error==="HTTP 429" && x.retryAt===batch[0].retryAt));
  } finally {fs.readFileSync=read;global.fetch=fetch;}
});
test("an explicitly requested transfer uses the current account, never an older first match",()=>{
  const {canTransfer,carryTranscript}=require("../lib/ptys");
  const root=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"mono-copies-"));
  const all=["main","work","empty"].map(name=>({name,dir:path.join(root,name)}));
  const id="11111111-2222-3333-4444-555555555555";
  const file=a=>path.join(a.dir,"projects","demo",id+".jsonl");
  try {
    for(const a of all.slice(0,2)){
      fs.mkdirSync(path.dirname(file(a)),{recursive:true});
      fs.writeFileSync(file(a),a.name);
    }
    assert.equal(canTransfer(all[1],all[0],id),false);
    assert.equal(canTransfer(all[1],all[2],id),true);
    assert.equal(canTransfer(all[1],all[2],"not-a-session"),false);
    assert.equal(carryTranscript(all[2],id,all,"work"),"work");
    assert.equal(fs.readFileSync(file(all[2]),"utf8"),"work");
    assert.equal(fs.readFileSync(file(all[0]),"utf8"),"main");
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});

test("sleep requires a confirmed idle agent without work, mail or drafts",()=>{
  const safe=require("../ui/lib/sleep");
  const {m,w}=fixture();
  Object.assign(w,{finished:true,idleConfirmed:true,lastActivity:100});
  w.spec.sessionId="sample";
  assert.ok(safe(w,m,200,100));
  assert.ok(!safe(w,m,199,100));
  for(const change of [{state:"running"},{state:"approval"},{finished:false},{needsInput:true},{backgroundRisk:true},
    {terminalDraft:true},{sending:true},{dispatching:true},{composing:true},{idleConfirmed:false},{team:true},{pid:null},
    {comp:{ta:{value:"draft"}}},{comp:{ta:{value:""},images:["pic"]}},{spec:{kind:"codex",sessionId:"sample"}},
    {spec:{kind:"claude"}},{spec:{kind:"opencode",sessionId:"sample"}}])assert.ok(!safe({...w,...change},m));
  for(const change of [{id:w.uid},{pending:new Map([[w.uid,1]])},{jobs:new Map([[w.uid,1]])},
    {mail:[{to:w.uid}]},{mail:[{id:w.uid}]},{inbox:[{id:w.uid}]}])
    assert.ok(!safe(w,Object.assign(Object.create(m),change)));
});

test("OpenCode's real screens: idle, busy, question, draft and an error left on screen",()=>{
  const {m,w}=fixture();
  Object.assign(w,{state:"running",statusLabel:"",paint(){},set(s){this.state=s;}});
  w.spec.kind="opencode";
  const show=(lines,x,y)=>{
    w.term.rows=lines.length;
    w.term.buffer.active={cursorX:x,cursorY:y,baseY:0,viewportY:0,length:lines.length,getLine:i=>lines[i]===undefined?undefined:{translateToString:()=>lines[i]}};
    m.parsed(w);
  };
  const foot="Build \u00b7 Big Pickle \u00b7 OpenCode \u00b7 ctrl+p menu", bar="\u2503 ";
  show(["",bar+"Ask anything, / for commands, @ for context\u2026","",foot],2,1);assert.ok(m.ready(w));
  show(["\u203a hi","","done","",bar,"",foot],2,4);assert.ok(m.ready(w));
  show(["\u203a hi","",bar,"","\ud83e\udfe7 esc interrupt \u00b7 "+foot],2,2);assert.ok(!m.ready(w));assert.equal(w.activity,"Working");
  show(["",bar,"","Press esc again to interrupt"],2,1);assert.ok(m.busyCodex(w));
  show(["",bar+"first",bar,"",foot],2,2);assert.ok(!m.ready(w));
  show(["  \u25b3 Permission required","","   Allow once   Always allow   Reject"],60,2);
  assert.equal(w.state,"approval");assert.ok(w.needsInput);
  // The error, or the words of a question, stay on screen but the prompt is back.
  m.jobs.set("w",{task:"x",submitted:true});
  show(["Error: build failed","Permission required was the message.","",bar,"",foot],2,3);
  assert.equal(w.state,"running");assert.equal(m.jobs.size,0);assert.ok(m.ready(w));
  assert.equal(m.inbox.at(-1).status,"Error");
  m.jobs.set("w",{task:"x",submitted:true});
  show(["Free usage limit reached. Connect a provider","",bar,"",foot],2,2);
  assert.equal(m.inbox.at(-1).status,"Usage limit");
});
test("sleep ignores MCP servers but not a running command",()=>{
  const Module=require("node:module"),load=Module._load;
  const root=[7,1,0,0,"","claude.exe"];
  let ptys;
  const file=require.resolve("../lib/ptys");
  Module._load=function(name,...a){return name==="node-pty"?{}:load.call(this,name,...a);};
  try{ delete require.cache[file]; ptys=require(file); } finally { Module._load=load; delete require.cache[file]; }
  const check=(entry,rows)=>ptys.commandIn(entry,rows);
  const e={pid:7};
  assert.equal(check(e,[root]),false);
  assert.equal(check(e,[root,[8,7,0,0,"","ResolveMCP.exe"],[9,7,0,0,"","cmd.exe"],[10,9,0,0,"","node.exe"],[12,10,0,0,"","sh"]]),false);
  for(const name of ["bash.exe","powershell.exe","pwsh","zsh","-zsh","sh","/bin/bash",""])
    assert.equal(check(e,[root,[8,7,0,0,"",name]]),true,name);
  assert.equal(check(e,[]),true); // no reading: stay awake
  const shim=[7,1,0,0,"","cmd.exe"],real=[8,7,0,0,"","claude.exe"];
  assert.equal(check({pid:7,wrapper:true},[shim,real,[9,8,0,0,"","uvx.exe"]]),false);
  assert.equal(check({pid:7,wrapper:true},[shim,real,[9,8,0,0,"","bash.exe"]]),true);
  const {summarize}=require("../lib/hooks");
  assert.equal(summarize({tool_name:"TaskCreate"}).background,false);
  for(const tool_name of ["Agent","CronCreate","Monitor","ScheduleWakeup","Workflow"])assert.equal(summarize({tool_name}).background,true);
  assert.equal(summarize({tool_name:"Bash",tool_input:{run_in_background:true}}).background,true);
});
