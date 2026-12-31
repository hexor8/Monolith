const args=process.argv.slice(2);
if (!args.includes("--standalone") || args.includes("--auto")) process.exit(2);
if(args[0]==="models")console.log("test/example-free\ntest/other");
else if(args[0]==="stats")console.log(JSON.stringify({tokens:{input:20,output:4},cost:0}));
else if(args[0]==="session")console.log(JSON.stringify([{directory:process.cwd(),title:"Sample",id:"ses_sample12345",updated:Date.now()}]));
else {
  if(args[0]!=="mini" || !args.includes("--session"))process.exit(2);
  console.log("Fake OpenCode",args.slice(2).join(" "));
  // Texts copied from OpenCode Mini 2.4.2: a bare bar as prompt, "esc interrupt" while busy, and a second Esc to stop.
  let busy=false,esc=0;
  const rl=require("./fake-input.cjs")(()=>{
    if(!busy)return;
    if(!esc++)return console.log("Press esc again to interrupt");
    busy=false;esc=0;console.log("\x1b[2J\x1b[HStep interrupted\n");rl.prompt();
  });
  rl.setPrompt("\u2503 ");
  rl.on("line",async line=>{
    const msg=rl.expand(line);
    if(process.env.MONOLITH_FAKE_TRUST){
      require("fs").appendFileSync(require("path").join(process.env.MONOLITH_DATA,"commands.jsonl"),
        JSON.stringify({id:process.env.MONOLITH_PANE,text:msg})+"\n");
      if(msg.startsWith("Forward ")){
        const {headers,url}=JSON.parse(process.env.OPENCODE_CONFIG_CONTENT).mcp.servers.monolith;
        const response=await fetch(url,{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",id:1,
          method:"tools/call",params:{name:"message",arguments:{id:msg.slice(8),text:"From Mini"}}})});
        if(!response.ok)throw Error("Team identity");
      }
    }
    if(msg==="probe-working")return console.log("esc interrupt \u00b7 Build");
    if(msg.startsWith("Hold open")){busy=true;return console.log("esc interrupt \u00b7 Build");}
    if(msg==="probe-permission")return console.log("Permission required");
    if(msg==="probe-error")return console.log("\x1b[2J\x1b[HError: test");
    if(msg==="probe-end")process.stdout.write("\x1b[2J\x1b[H");
    console.log("OpenCode reply",msg);
    rl.prompt();
  });
  rl.prompt();
}
