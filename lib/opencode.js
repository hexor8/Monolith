const {execFile} = require("node:child_process");
const crypto = require("node:crypto");
const modelID = /^[\w.-]+(?:\/[\w.:@-]+)+$/; // OpenRouter ids have more than one slash
const sessionID = /^ses_[a-zA-Z0-9_-]{8,80}$/;
function options(spec) {
  if (spec.model && !modelID.test(spec.model)) throw Error("Invalid OpenCode model");
  if (spec.resume && !sessionID.test(spec.resume)) throw Error("Invalid OpenCode session");
  const session = spec.resume || "ses_" + crypto.randomBytes(13).toString("hex");
  const args = ["mini","--standalone","--session",session];
  if (spec.model) args.push("--model",spec.model);
  return {session,args};
}
function config(link) {
  return JSON.stringify({mcp:{servers:{monolith:{type:"remote",url:link.url,
    headers:{Authorization:"Bearer "+link.key}}}}});
}
// Only fixed arguments go through a batch shim. User text goes through the PTY.
function read(file,what,cwd) {
  const args = {models:["models"],sessions:["session","list","--format","json"],stats:["stats","--json","--full"]}[what];
  if (!file || !Array.isArray(args)) return Promise.reject(Error("OpenCode unavailable"));
  args.push("--standalone");
  const batch=process.platform==="win32" && /\.cmd$/i.test(file);
  return new Promise((resolve,reject)=>execFile(batch?"cmd.exe":file,
    batch?["/d","/s","/c",'""'+file+'" '+args.join(" ")+'"']:args,
    {cwd,env:{...process.env,PWD:cwd},windowsVerbatimArguments:batch,windowsHide:true,timeout:15000,maxBuffer:4e6},(err,out)=>{
      if(err)return reject(Error("OpenCode unavailable"));
      try {
        if(what==="models")return resolve(out.split(/\s+/).filter(x=>modelID.test(x)));
        const data=JSON.parse(out);
        if(what==="stats")return resolve(data);
        resolve(data.filter(x=>sessionID.test(x.id)).map(x=>({id:x.id,kind:"opencode",
          title:x.title||"OpenCode",cwd:x.directory||cwd,mtime:x.updated})));
      } catch { reject(Error("Unsupported OpenCode data")); }
    }));
}
module.exports={options,config,read};
