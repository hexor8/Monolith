// Worktree per agent, its changes, and the token count of a conversation. Uses real git in a temp folder.
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { execFileSync } = require("node:child_process");
const { worktree, changes } = require("../lib/git"), { used } = require("../claude-data");
const temp = (t) => { const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "mono-git-"))); t.after(() => fs.promises.rm(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
const git = (cwd, ...a) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { encoding: "utf8" });

test("each agent gets its own worktree and its changes are shown", async (t) => {
  const root = path.join(temp(t), "shop"), sub = path.join(root, "app");
  fs.mkdirSync(sub, { recursive: true });
  assert.match((await worktree(root, "x")).error, /not a git project/);
  git(root, "init", "-q");
  fs.writeFileSync(path.join(sub, "a.txt"), "one\n");
  assert.match((await worktree(root, "x")).error, /first commit/);
  assert.match((await changes(root)).diff, /\+one/, "a project without commits");
  git(root, "add", "."); git(root, "commit", "-qm", "start");

  const a = await worktree(sub, "Fix login; rm -rf ~"), b = await worktree(sub, "Fix login; rm -rf ~");
  assert.equal(a.branch, "monolith/fix-login-rm-rf");
  assert.equal(b.branch, "monolith/fix-login-rm-rf-2");
  assert.equal(path.normalize(a.cwd + "/"), path.join(`${root}.worktrees`, "fix-login-rm-rf", "app/"));
  const inner = await worktree(a.cwd, "nested");
  assert.equal(path.normalize(inner.cwd + "/"), path.join(`${root}.worktrees`, "nested", "app/"), "not inside another worktree");

  fs.writeFileSync(path.join(a.cwd, "a.txt"), "two\n");
  git(a.cwd, "commit", "-qam", "agent work");
  fs.writeFileSync(path.join(a.cwd, "new.txt"), "fresh\n");
  const before = git(a.cwd, "status", "--porcelain"), c = await changes(a.cwd);
  for (const line of ["-one", "+two", "+fresh"]) assert.ok(c.diff.split("\n").includes(line), line);
  assert.equal(c.sinceStart, true);
  assert.equal(git(a.cwd, "status", "--porcelain"), before, "looking must not stage anything");
  assert.equal((await changes(b.cwd)).diff, "");
  assert.equal((await changes(root)).diff, "");

  fs.writeFileSync(path.join(root, "big.txt"), "x\n".repeat(9e5));
  const big = await changes(root);
  assert.ok(big.cut && big.diff.length <= 1e6);
});
test("looking at changes runs no program from the project", async (t) => {
  const dir = temp(t), root = path.join(dir, "p"), mark = path.join(dir, "ran");
  fs.mkdirSync(root);
  git(root, "init", "-q");
  fs.writeFileSync(path.join(root, ".gitattributes"), "*.txt filter=x.Y diff=d\n");
  fs.writeFileSync(path.join(root, "a.txt"), "one\n");
  git(root, "add", "."); git(root, "commit", "-qm", "start");
  const run = `touch '${mark}'; cat`;
  for (const [k, v] of [["filter.x.Y.clean", run], ["filter.x.Y.process", run], ["filter.x.Y.required", "true"], ["diff.d.textconv", run], ["diff.d.command", run], ["core.fsmonitor", run]]) git(root, "config", k, v);
  fs.writeFileSync(path.join(root, "a.txt"), "two\n"); fs.writeFileSync(path.join(root, "b.txt"), "new\n");
  fs.writeFileSync(path.join(root, ".git", "hooks", "post-index-change"), `#!/bin/sh\ntouch '${mark}'\n`, { mode: 0o755 });
  const written = path.join(dir, "written");
  git(root, "config", `branch.${git(root, "branch", "--show-current").trim()}.monolithbase`, "--output=" + written);
  const c = await changes(root);
  assert.ok(!fs.existsSync(written), "a file was written outside the project");
  assert.equal(c.sinceStart, false);
  assert.ok(!fs.existsSync(mark), "a program from the project ran");
  assert.match(c.diff, /\+two[^]*\+new/);
});
test("shows an edit of the same size made right after a commit", async (t) => {
  const root = temp(t), file = path.join(root, "a.txt"), then = new Date("2026-01-01T00:00:00Z");
  git(root, "init", "-q"); git(root, "config", "core.trustctime", "false"); git(root, "config", "core.checkStat", "minimal");
  fs.writeFileSync(file, "one\n"); fs.utimesSync(file, then, then);
  git(root, "add", "."); git(root, "commit", "-qm", "start");
  fs.writeFileSync(file, "two\n"); fs.utimesSync(file, then, then); fs.utimesSync(path.join(root, ".git", "index"), then, then);
  assert.match((await changes(root)).diff, /\+two/);
});
test("a branch called monolith, and a folder that was never committed", async (t) => {
  const root = path.join(temp(t), "p"), sub = path.join(root, "later");
  fs.mkdirSync(sub, { recursive: true });
  git(root, "init", "-q", "-b", "monolith"); git(root, "commit", "-q", "--allow-empty", "-m", "start");
  const a = await worktree(sub, "Fix");
  assert.equal(a.branch, "monolith-fix");
  assert.ok(fs.existsSync(a.cwd) && path.basename(path.resolve(a.cwd)) === "later");
});
test("counts a reply once, also when it is written in parts", async (t) => {
  const file = path.join(temp(t), "s.jsonl");
  const line = (id, out) => JSON.stringify({ type: "assistant", message: { id, usage: { input_tokens: 2, cache_creation_input_tokens: 3, cache_read_input_tokens: 10, output_tokens: out } } }) + "\n";
  fs.writeFileSync(file, line("a", 1) + line("a", 7) + "null\n" + line("b", 1).slice(0, 20));
  assert.deepEqual(await used(file), { input: 5, cached: 10, output: 7 });
  fs.writeFileSync(file, line("a", 1) + line("a", 7) + "null\n" + line("b", 1));
  assert.deepEqual(await Promise.all([used(file), used(file)]), Array(2).fill({ input: 10, cached: 20, output: 8 }));
});
