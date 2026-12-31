// Short-lived, read-only account queries. Only normalized numbers live in this cache.
const {spawn}=require("node:child_process");
const {createInterface}=require("node:readline");
const oc=require("./opencode");
const cache=new Map();
const numeric=x=>Number.isFinite(x) && x>=0 ? x : null;
function normalize(kind,raw,at=Date.now()){
  const limits=[];
  let tokens=null,cost=null;
  if(kind==="codex"){
    const snapshot=raw.limits?.rateLimits;
    for(const item of [snapshot?.primary,snapshot?.secondary]){
      if(numeric(item?.usedPercent)==null)continue;
      const m=numeric(item.windowDurationMins);
      limits.push({label:!m?"Limit":m%1440===0?m/1440+" days":m%60===0?m/60+" hours":m+" min",
        percent:item.usedPercent,reset:numeric(item.resetsAt)*1000||null});
    }
    tokens=numeric(raw.usage?.summary?.lifetimeTokens);
  }else if(kind==="opencode"){
    const t=raw.tokens;
    if(numeric(t?.input)!=null && numeric(t.output)!=null)tokens=t.input+t.output;
    cost=numeric(raw.cost);
  }else{
    for(const [key,label] of [["five","5 hours"],["week","Weekly"]]){
      if(numeric(raw[key]?.utilization)!=null)limits.push({label,percent:raw[key].utilization,reset:Date.parse(raw[key].resets_at)||null});
    }
    tokens=numeric(raw.split?.seven_day?.tokens);
    at=raw.at;
  }
  return {limits,tokens,cost,at,error:!limits.length && tokens==null?"No reading returned":null};
}
function codex(file,home){
  if(!file)return Promise.reject(Error("CLI missing"));
  const batch=process.platform==="win32" && /\.cmd$/i.test(file);
  return new Promise((resolve,reject)=>{
    const p=spawn(batch?"cmd.exe":file,batch?["/d","/s","/c",'""'+file+'" app-server"']:["app-server"],
      {env:{...process.env,CODEX_HOME:home},cwd:home,windowsHide:true,windowsVerbatimArguments:batch,stdio:["pipe","pipe","ignore"]});
    const lines=createInterface({input:p.stdout});
    let done=false;
    const result={};
    function end(){
      if(done)return;
      done=true; clearTimeout(timer);lines.close();p.stdin.end();
      // EOF normally shuts the server down. Also bound a hung CLI or batch wrapper.
      const kill=setTimeout(()=>{
        if(p.exitCode!=null||p.signalCode||!p.pid)return;
        if(process.platform==="win32")spawn("taskkill",["/PID",String(p.pid),"/T","/F"],{windowsHide:true,stdio:"ignore"}).on("error",()=>{});
        else p.kill();
      },1000);
      p.once("exit",()=>clearTimeout(kill));
      resolve(result);
    }
    const timer=setTimeout(end,15000);
    p.once("error",end);p.stdin.on("error",end);lines.once("close",end);
    const send=(id,method,params)=>p.stdin.write(JSON.stringify({id,method,params})+"\n");
    let ready=false;
    lines.on("line",line=>{
      if(done)return;
      let m;try{m=JSON.parse(line)}catch{return}
      if(m.id===1 && !ready){
        if(m.error)return end();
        ready=true;
        send(undefined,"initialized",{});
        send(2,"account/rateLimits/read",{});
        send(3,"account/usage/read",{});
      } else if(ready && [2,3].includes(m.id)){
        result[m.id===2?"limits":"usage"]=m.result||null;
        if(Object.keys(result).length===2)end();
      }
    });
    send(1,"initialize",{clientInfo:{name:"monolith",version:"1.6.0"},capabilities:{experimentalApi:true}});
  });
}
function read(kind,file,home){
  const key=JSON.stringify([kind,file,home]);
  const previous=cache.get(key);
  if(previous && Date.now()-previous.time<180000)return previous.promise;
  const promise=(kind==="codex"?codex(file,home):oc.read(file,"stats",home))
    .then(raw=>normalize(kind,raw)).catch(()=>({limits:[],error:"CLI unavailable"}));
  cache.set(key,{promise,time:Date.now()});
  return promise;
}
module.exports={read,normalize};
