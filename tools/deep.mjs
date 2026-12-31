import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

export async function deep({js,shot,cdp,sleep,until,local,put}) {
  const check=async (expr,label)=>assert.ok(await js(expr),label);
  const cache=path.join(local,"PHASE","personal","claude","accounts_cache.json");
  const row=(percent,age=0)=>{
    const value={utilization:percent,resets_at:new Date(Date.now()+3600000).toISOString()};
    return {at:(Date.now()-age)/1000,data:{five_hour:value,seven_day:value}};
  };
  await js("app.apply({askNames:false,autoResume:false,defaultView:'terminal'})");
  await js("app.refreshUsage(false)");
  for(const n of [0,29,98,100]){
    const body=JSON.stringify({acc2:row(n),work:row(100-n)});
    put(cache,body);
    await js("app.refreshUsage(false,true,true)");
    assert.deepEqual(await js("['main','work'].map(a=>app.usageInfo[a]?.five?.utilization)"),[n,100-n]);
    assert.equal(fs.readFileSync(cache,"utf8"),body);
  }
  for(const body of ["{",JSON.stringify({acc2:row(22,181000)}),"null"]){
    put(cache,body);
    await check("hex.usage('main',true,true).then(v=>v===null)","Invalid reading accepted");
  }
  put(cache,JSON.stringify({acc2:row(7),work:row(37)}));
  await js("app.refreshUsage(true,true)");
  console.log("Read-only shared usage, zero, full, stale, partial and mapped readings passed");
  const key=async(key,modifiers=0)=>{
    if(process.platform==='darwin' && modifiers===2)modifiers=4;
    for(const type of ["keyDown","keyUp"])await cdp("Input.dispatchKeyEvent",{type,key,modifiers,windowsVirtualKeyCode:key==="Escape"?27:key.charCodeAt(0)});
    await sleep(100);
  };
  const launch=names=>js("app.open("+JSON.stringify(names)+".map(title=>({...app.launchSpec('claude'),title,renamed:true}))).then(()=>true)");
  await launch(["First"]);await launch(["Left","Right"]);
  await until("three independent processes",()=>js("[...app.panes.values()].filter(p=>p.pid && p.screenText().includes('Fake Claude')).length===3"));
  await js("app.renderSide();$('#agentsBody').scrollTop=0");
  const order=()=>js("app.workspaces.map(w=>Layout.ids(w.tree).map(id=>app.panes.get(id).spec.title).join('/')).join(',')");
  const pids=await js("[...app.panes.values()].map(p=>p.pid)");
  const drag=async (from,to,cancel=false)=>{
    const point=(selector,ratio)=>js("(()=>{const b=document.querySelector("+JSON.stringify(selector)+").getBoundingClientRect();return {x:b.left+28,y:b.top+b.height*"+ratio+"}})()");
    const a=await point(from,.5),b=await point(to,.12);
    await cdp("Input.dispatchMouseEvent",{type:"mousePressed",...a,button:"left",buttons:1,clickCount:1});
    await cdp("Input.dispatchMouseEvent",{type:"mouseMoved",...b,buttons:1});
    await check("app.dragging && !!$('.dropLine')","Drag indicator missing");
    await js("app.renderSide()");
    if(cancel)await key("Escape");
    await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",...b,button:"left",clickCount:1});
    await sleep(125);
    await check("!app.dragging && !$('.dropLine')","Drag state left behind");
  };
  await drag(".wslabel",".wsgroup",true);assert.equal(await order(),"First,Left/Right");
  await drag(".wslabel",".wsgroup");assert.equal(await order(),"Left/Right,First");
  await drag(".multi .agent:last-child",".multi .agent");assert.equal(await order(),"Right/Left,First");
  await key("2",2);await check("app.focus.spec.title==='First'","Ctrl+2 selected old order");
  await key("1",2);await check("app.active===app.workspaces[0]","Ctrl+1 selected old order");
  assert.deepEqual(await js("[...app.panes.values()].map(p=>p.pid)"),pids);
  await shot("ordered");
  await js("app.save()");
  await js("hex.killAll()");await until("stop for reload",()=>js("[...app.panes.values()].every(p=>!p.alive)"));
  await cdp("Page.reload");
  await until("reload",async()=>{try{return await js("app.ready && app.panes.size===3")}catch{return false}});
  assert.equal(await order(),"Right/Left,First");
  console.log("Group and pane drops, Escape, process stability, shortcuts and reload passed");
  await js("$('#recentToggle').click()");
  await until("history",()=>js("!!$('.recentLink') && !$('.agent')"));
  await js("$('.recentLink').click()");
  await until("resume trust choice",()=>js("!app.showRecent && app.focus.alive && app.focus.spec.sessionId && app.focus.screenText().includes('Trust this folder?')"));
  await sleep(1700);
  await check("!app.manager.ready(app.focus)","Trust mistaken for a prompt");
  await shot("resume-trust");
  const sid=await js("app.focus.spec.sessionId");
  await js("app.closePane(app.focus,false)");
  await js("app.renderSide();$('#recentToggle').click()");
  await until("closed",()=>js("!!$('#agentsBody .item')"));
  await js("$('#agentsBody .item').click()");
  await until("reopen",()=>js("app.focus.spec.sessionId==="+JSON.stringify(sid)+" && app.focus.alive && !app.showRecent"));
  await js("app.resume(app.focus.spec)");
  assert.equal(await js("app.panes.size"),4);
  console.log("Recent and recently closed navigation plus duplicate prevention passed");
  await launch(["Coordinator"]);
  await until("idle coordinator",()=>js("app.focus?.state==='waiting' && app.focus.pid && app.manager.ready(app.focus)"));
  await js("app.renderSide();$('.agent.on').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));[...document.querySelectorAll('#menu button')].find(x=>x.textContent==='Set as boss').click()");
  await until("boss ready",()=>js("app.manager.pane?.screenText().includes('Manager bridge connected')"));
  await js("app.save()");
  await js("hex.killAll()");await until("shutdown",()=>js("[...app.panes.values()].every(p=>!p.alive)"));
  await js("app.manager.paused=false;app.save()");
  await cdp("Page.reload");
  await until("boss restore",async()=>{try{return await js("app.ready && app.manager.pane?.screenText().includes('Manager bridge connected')")}catch{return false}});
  await sleep(1700);
  await check("app.manager.jobs.size===0 && app.manager.inbox.length===0 && !app.manager.pane.turn","Replayed an order on restart");
  await js("app.manager.pause();app.save()");
  await js("hex.killAll()");await until("shutdown",()=>js("[...app.panes.values()].every(p=>!p.alive)"));
  await cdp("Page.reload");
  await until("paused restore",async()=>{try{return await js("app.ready && app.manager.pane && app.manager.paused")}catch{return false}});
  await sleep(1000);await check("[...app.panes.values()].every(p=>!p.alive)","Paused restore launched a process");
  console.log("Boss selection, restart without replay and paused restart passed");
}
