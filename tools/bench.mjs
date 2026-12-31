import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export async function benchmark({ child, js, root, sleep, until, cdp }) {
  const sample = async phase => {
    await sleep(2000);
    const roots = await js("[...app.panes.values()].map(p=>p.pid).filter(Boolean).join(',')");
    const script = fs.readFileSync(path.join(root,"tools","measure.ps1"),"utf8");
    const raw = JSON.parse(execFileSync("powershell.exe", ["-NoProfile","-Command", "& {\n" + script + "\n} $env:BENCH_ROOT $env:BENCH_AGENTS"], {
      encoding:"utf8", windowsHide:true, env:{...process.env,BENCH_ROOT:String(child.pid),BENCH_AGENTS:roots || "0"}
    }));
    if (raw.some(s=>s.ui<2 || (roots && s.agents<roots.split(',').length))) throw Error("Missing benchmark processes");
    const first=raw[0],last=raw.at(-1);
    const stats={phase};
    for(const group of ["ui","agents"]){
      stats[group+"MiB"]=+(raw.reduce((sum,s)=>sum+s[group+"WorkingSetPrivate"],0)/raw.length).toFixed(1);
      stats[group+"CPU"]=+(100*(last[group+"Ticks"]-first[group+"Ticks"])/(last.time-first.time)/last.cores).toFixed(2);
    }
    console.log(JSON.stringify(stats));
  };
  await sample("idle");
  if(process.argv.includes("--scale")){
    await js("app.apply({askNames:false,defaultView:'terminal'})");
    for(const count of [1,4,8]){
      const add=count===1?1:count===4?3:4;
      await js("void app.open(Array.from({length:"+add+"},(_,i)=>({...app.launchSpec('claude'),title:'Sample '+i})))");
      await until("all ready",()=>js("app.panes.size==="+count+" && [...app.panes.values()].every(p=>p.pid && p.screenText().includes('Fake'))"));
      await js("Promise.all([...app.panes.values()].filter(p=>!p.finished).map(p=>{p.comp.ta.value='Between tools';return p.submit()}))");
      await until("all stopped",()=>js("[...app.panes.values()].every(p=>p.finished)"));
      await sample("awake-"+count);
      if(process.argv.includes("--sleep")){
        await js("Promise.all([...app.panes.values()].map(p=>p.sleepAgent()))");
        await until("all asleep",()=>js("[...app.panes.values()].every(p=>!p.pid && p.spec.asleep)"));
        await sleep(9500); // allow the idle Windows process helper to exit
        await sample("asleep-"+count);
        if(count<8){
          await js("Promise.all([...app.panes.values()].map(p=>p.start()))");
          await until("restored",()=>js("[...app.panes.values()].every(p=>p.pid && p.state==='waiting')"));
        }
      }
    }
    await js("hex.killAll()");
    return;
  }
  await js("app.apply({askNames:false,defaultView:'chat'})");
  await js("app.open(Array(4).fill('claude').map((kind,i)=>({...app.launchSpec(kind),title:'Task '+i}))); void 0");
  await until("benchmark agents", () => js("app.panes.size===4 && [...app.panes.values()].every(p=>p.screenText().includes('Fake'))"));
  for (let i=1; i<=5; i++) {
    await js(`Promise.all([...app.panes.values()].map(p=>{p.comp.ta.value='Check the build and review the changes, step ${i}';return p.submit()}))`);
    await sleep(900);
  }
  await until("all replies", () => js("[...app.panes.values()].every(p=>p.screenText().includes('step 5'))"));
  await sample("four-chat");
  await js("[...app.panes.values()].forEach(p=>p.chat.show(false))");
  await sample("four-terminal");
  // Identical synthetic terminal traffic, after RAM sampling. TaskDuration
  // measures renderer main-thread work, not CPU for the whole machine.
  await cdp("Performance.enable");
  const metrics = async()=>Object.fromEntries((await cdp("Performance.getMetrics")).result.metrics.map(m=>[m.name,m.value]));
  const start = await metrics();
  await js(`(async()=>{
    for(let n=0;n<100;n++) {
      for(const p of app.panes.values()) p.term.write(("Output "+n+"  \\x1b[32mcheck passed\\x1b[0m\\r\\n").repeat(20));
      await new Promise(done=>setTimeout(done,40));
    }
  })()`);
  await sleep(300);
  const end = await metrics();
  const busy = 100*(end.TaskDuration-start.TaskDuration)/(end.Timestamp-start.Timestamp);
  console.log(JSON.stringify({rendererBusyPercent:+busy.toFixed(1),canvases:await js("document.querySelectorAll('.xterm-screen canvas').length")}));
  await js("hex.killAll()");
  await until("all four terminal exits",()=>js("[...app.panes.values()].every(p=>!p.alive && !p.pid)"));
  await sleep(800);
  if(!await js("app.ready && app.panes.size===4")) throw Error("UI did not survive shutdown");
  console.log("Four process exits and UI responsiveness verified");
}
