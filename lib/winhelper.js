// One long-lived PowerShell for the two things Node can't do on Windows: press keys (Wispr shortcut)
// and list processes with their parents (per-agent RAM/CPU). Started on first use only.
const { spawn } = require("child_process");

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Runtime.InteropServices;
public class MonoKeys { [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra); }
'@
[Console]::Out.WriteLine('ready')
while ($true) {
  $line = [Console]::In.ReadLine(); if ($line -eq $null) { break }
  try {
    if ($line.StartsWith('keys ')) {
      $vk = $line.Substring(5).Split(',') | % { [byte]$_ }
      foreach ($v in $vk) { [MonoKeys]::keybd_event($v, 0, 0, [UIntPtr]::Zero) }
      [array]::Reverse($vk); foreach ($v in $vk) { [MonoKeys]::keybd_event($v, 0, 2, [UIntPtr]::Zero) }
      [Console]::Out.WriteLine('{"ok":true}')
    } elseif ($line -eq 'procs') {
      $p = Get-CimInstance Win32_Process -Property Name,ProcessId,ParentProcessId,WorkingSetSize,KernelModeTime,UserModeTime |
        % { ,@($_.ProcessId, $_.ParentProcessId, [int64]$_.WorkingSetSize, [int64]($_.KernelModeTime + $_.UserModeTime), '', $_.Name) }
      [Console]::Out.WriteLine((ConvertTo-Json -Compress -Depth 3 @{ ok = $true; procs = @($p) }))
    } else { [Console]::Out.WriteLine('{"ok":false,"error":"unknown command"}') }
  } catch { [Console]::Out.WriteLine((ConvertTo-Json -Compress @{ ok = $false; error = $_.Exception.Message })) }
}
`;

// Release the PowerShell runtime between occasional samples. The System panel
// polls every four seconds and keeps it warm while visible.
let idle;
function releaseLater(worker) {
  clearTimeout(idle);
  idle=setTimeout(()=>{
    if(worker!==child || queue.length)return;
    child=null; buf="";
    worker.stdin.end();
  },9000);
  idle.unref();
}
let child = null, buf = "", queue = [], ready = null;

function ensure() {
  if (child) return ready;
  child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", "-"],
    { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  const worker=child;
  ready = new Promise((resolve, reject) => {
    child.stdout.on("data", (d) => {
      if(worker!==child)return;
      buf += d;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (line === "ready") { resolve(); continue; }
        const job = queue.shift();
        if(!queue.length)releaseLater(worker);
        if (job) { try { job.resolve(JSON.parse(line)); } catch { job.resolve({ ok: false, error: "bad helper reply" }); } }
      }
    });
    child.stderr.on("data", (d) => console.error("[winhelper]", String(d).trim()));
    child.on("exit", () => { if(child!==worker)return; child = null; for (const j of queue.splice(0)) j.resolve({ ok: false, error: "helper exited" }); reject(new Error("helper exited")); });
  });
  ready.catch(() => {});
  child.stdin.write(SCRIPT.replace(/\r?\n/g, "\r\n") + "\r\n");
  return ready;
}

async function send(cmd) {
  if (process.platform !== "win32" && cmd === "procs") return { ok: true, procs: require("./unix-procs").list() };
  if (process.platform !== "win32") return { ok: false, error: "Windows only" };
  clearTimeout(idle);
  try { await ensure(); } catch (e) { return { ok: false, error: e.message }; }
  return new Promise((resolve) => { queue.push({ resolve }); child.stdin.write(cmd + "\r\n"); });
}

const stop = () => { try { child?.kill(); } catch {} };

module.exports = { send, stop };
