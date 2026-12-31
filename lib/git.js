// Git helpers: a separate working copy per agent, and what an agent changed. Nothing here deletes or commits.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const LIMIT = 1e6; // characters of diff sent to the window
const EMPTY = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"; // git's empty tree, for a project without commits

// fsmonitor and external diff tools come from the project's own config; looking at changes must not run them.
function git(cwd, args, env) {
  return new Promise((resolve) => execFile("git", ["-C", cwd, "-c", "core.fsmonitor=false", ...args],
    { windowsHide: true, maxBuffer: LIMIT, env: { ...process.env, LC_ALL: "C", ...env } },
    (err, out, bad) => resolve({ ok: !err, cut: err?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER", out: out.replace(/\r?\n$/, ""),
      error: err?.code === "ENOENT" ? "Git was not found." : bad.match(/^(?:fatal|error): .*/m)?.[0] || bad.trim() || err?.message })));
}
async function rootOf(cwd) {
  const r = await git(cwd, ["rev-parse", "--show-toplevel"]);
  return r.ok ? { root: path.normalize(r.out) } : { error: /not a git/i.test(r.error) ? "This folder is not a git project." : r.error };
}
// Filters (.gitattributes + config) are programs too: switch every configured one off for the calls that read files.
async function noFilters(root) {
  const names = (await git(root, ["config", "--null", "--name-only", "--get-regexp", "^filter\\."])).out.split("\0").filter(Boolean).map((k) => k.slice(0, k.lastIndexOf(".")));
  const set = [...new Set(names)].flatMap((k) => [[`${k}.clean`, ""], [`${k}.smudge`, ""], [`${k}.process`, ""], [`${k}.required`, "false"]]);
  set.push(["core.hooksPath", "/dev/null"]); // git also runs a hook (post-index-change) when an index is written
  return Object.assign({ GIT_CONFIG_COUNT: String(set.length) }, ...set.map(([k, v], i) => ({ [`GIT_CONFIG_KEY_${i}`]: k, [`GIT_CONFIG_VALUE_${i}`]: v })));
}

// New branch monolith/<name> in <project>.worktrees/<name>, starting from the project's last commit.
async function worktree(cwd, title) {
  const { root, error } = await rootOf(cwd);
  if (error) return { error };
  const head = await git(root, ["rev-parse", "--verify", "HEAD"]);
  if (!head.ok) return { error: "Make a first commit, then an agent can get its own worktree." };
  const slug = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agent";
  // Git can't have both a branch "monolith" and branches "monolith/…".
  // From inside an agent's worktree, new ones still go next to the main project, not nested.
  const main = path.normalize((await git(root, ["worktree", "list", "--porcelain"])).out.match(/^worktree (.*)$/m)?.[1] || root);
  const prefix = (await git(root, ["rev-parse", "--verify", "--quiet", "refs/heads/monolith"])).ok ? "monolith-" : "monolith/";
  for (let n = 1; n < 100; n++) {
    const name = n > 1 ? `${slug}-${n}` : slug, branch = prefix + name, dir = path.join(`${main}.worktrees`, name);
    if (fs.existsSync(dir) || (await git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`])).ok) continue;
    const made = await git(root, ["worktree", "add", "-b", branch, dir, head.out]);
    if (!made.ok) return { error: made.error };
    await git(root, ["config", `branch.${branch}.monolithbase`, head.out]); // so changes() also shows what the agent committed
    const sub = path.join(dir, (await git(cwd, ["rev-parse", "--show-prefix"])).out);
    fs.mkdirSync(sub, { recursive: true }); // a folder that was never committed is not in the new copy
    return { cwd: sub, branch };
  }
  return { error: "Too many worktrees with this name." };
}

// Everything different from the last commit (or, in a worktree made here, from where its branch started), new files included.
async function changes(cwd) {
  const { root, error } = await rootOf(cwd);
  if (error) return { error };
  const branch = (await git(root, ["branch", "--show-current"])).out;
  const saved = branch && await git(root, ["config", "--get", `branch.${branch}.monolithbase`]);
  // The saved value comes from the project's config. Anything but a commit id could be read as an option, such as --output=<file>.
  const started = saved?.ok && /^[0-9a-f]{40,64}$/.test(saved.out);
  const base = started ? saved.out : (await git(root, ["rev-parse", "--verify", "--quiet", "HEAD"])).out || EMPTY;
  // Mark new files in a copy of the index, never in the project's own.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "monolith-diff-")), env = { ...await noFilters(root), GIT_INDEX_FILE: path.join(tmp, "index") };
  try {
    const index = path.resolve(root, (await git(root, ["rev-parse", "--git-path", "index"])).out);
    if (fs.existsSync(index)) {
      const at = Math.floor(fs.statSync(index).mtimeMs / 1000);
      fs.copyFileSync(index, env.GIT_INDEX_FILE);
      fs.utimesSync(env.GIT_INDEX_FILE, at, at); // git rereads files as new as the index; a newer copy would hide an edit made right after a commit
    }
    const added = await git(root, ["add", "--intent-to-add", "--", "."], env);
    if (!added.ok) return { error: added.error };
    const diff = await git(root, ["diff", "--no-ext-diff", "--no-textconv", "--no-color", "--ignore-submodules=dirty", base, "--"], env);
    if (!diff.ok && !diff.cut) return { error: diff.error };
    return { root, branch, sinceStart: !!started, diff: diff.out, cut: diff.cut };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

module.exports = { worktree, changes };
