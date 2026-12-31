// Linux and Mac: process list and tree kill (Windows uses winhelper.js and taskkill).
const fs = require("fs");
const { execFileSync } = require("child_process");

// A Mac has no /proc. ps gives "[hours:]minutes:seconds.hundredths" of CPU time and a start time of five words, then the name.
function macList(text = execFileSync("/bin/ps", ["-axo", "pid=,ppid=,rss=,stat=,time=,lstart=,ucomm="], { encoding: "utf8", maxBuffer: 1e7, env: { LC_ALL: "C" } })) {
  return text.split("\n").flatMap((l) => {
    const [pid, ppid, rss, stat, time, ...start] = l.trim().split(/\s+/);
    return !time || stat[0] === "Z" ? [] : [[+pid, +ppid, rss * 1024, Math.round(time.split(":").reduce((s, n) => s * 60 + +n, 0) * 1e7), start.slice(0, 5).join(" "), start.slice(5).join(" ")]];
  });
}

// Rows: [pid, ppid, rss bytes, cpu in 100ns, start time, name]. shortcut: assumes 4 KiB pages and 100 ticks/s, true on x86-64.
function list() {
  if (process.platform === "darwin") return macList();
  return fs.readdirSync("/proc").filter((d) => /^\d+$/.test(d)).flatMap((d) => {
    try {
      const s = fs.readFileSync(`/proc/${d}/stat`, "utf8");
      const f = s.slice(s.lastIndexOf(")") + 2).split(" "); // the name in brackets may contain spaces
      return f[0] === "Z" ? [] : [[+d, +f[1], f[21] * 4096, (+f[11] + +f[12]) * 1e5, f[19], s.slice(s.indexOf("(") + 1, s.lastIndexOf(")"))]];
    } catch { return []; } // it ended while we were reading
  });
}

function tree(root, rows = list()) {
  const out = rows.filter((r) => r[0] === root);
  for (let i = 0; i < out.length; i++) out.push(...rows.filter((r) => r[1] === out[i][0]));
  return out;
}

// Ask the whole tree to end, then force whatever is left. The start time guards against a reused pid.
async function killTree(root, wait = 2000) {
  const targets = tree(root);
  const left = () => { const now = new Map(list().map((r) => [r[0], r[4]])); return targets.filter((r) => now.get(r[0]) === r[4]); };
  const signal = (rows, name) => { for (const [pid] of rows) try { process.kill(pid, name); } catch {} };
  signal(targets, "SIGTERM");
  signal(left(), "SIGHUP"); // interactive shells ignore SIGTERM
  for (const end = Date.now() + wait; Date.now() < end && left().length;) await new Promise((r) => setTimeout(r, 50));
  signal(left(), "SIGKILL");
}

module.exports = { list, macList, tree, killTree };
