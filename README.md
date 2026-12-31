# MONOLITH

A Windows, Mac and Linux app for running several Claude Code, Codex and OpenCode agents side by side, on as many accounts as you have.

![Four agents in one window](docs/grid.png)

Free and open source, by HEXOR_8. MONOLITH is unofficial and isn't connected to Anthropic, OpenAI or OpenCode. Bring your own CLI access. Provider charges may apply.

## Install

1. Install [Claude Code](https://code.claude.com/docs/en/setup), [Codex](https://developers.openai.com/codex/cli), or [OpenCode 2](https://opencode.ai/docs/).
2. Download the Windows installer from [Releases](https://github.com/hexor8/monolith/releases) and run it.
3. MONOLITH opens on a setup screen. Press **Sign in** next to the tool you use and follow the steps in your browser. If you're already signed in to that tool, press **Open MONOLITH**.

The installer isn't code-signed, so Windows SmartScreen may warn you. Choose **More info → Run anyway** if you trust the download. The release page lists its SHA-256 so you can check the file first.

![Setup screen](docs/setup.png)

### Mac

The Mac version is new. It has passed automatic tests on GitHub's Macs with stand-in agents, but nobody has used it day to day yet. Tell us if something is off.

1. Install Claude Code, Codex, or [OpenCode 2](https://opencode.ai/docs/).
2. Download the `.dmg` from [Releases](https://github.com/hexor8/monolith/releases): `mac-arm64` for Apple silicon (M1 and newer), `mac-x64` for Intel.
3. Open it and drag MONOLITH to **Applications**.
4. The app isn't notarized by Apple, so macOS blocks it the first time. Try to open it once, then go to **System Settings → Privacy & Security** and choose **Open Anyway** if you trust the download.

Use ⌘ instead of Ctrl for app shortcuts and ⌘+Shift+[ or ] to switch workspaces. Ctrl+C still interrupts a terminal program. Claude limits can be unavailable because MONOLITH does not query Keychain. Opening at login remains Windows-only.

### Linux

The Linux version was made by [Gab](https://github.com/gab496218-ui). It is newer than the Windows one and has been used day to day only on CachyOS (Arch) with KDE Plasma on Wayland, on a 64-bit Intel/AMD PC. Tell us if something is off on your system.

1. Install Claude Code, Codex, or [OpenCode 2](https://opencode.ai/docs/).
2. Download `MONOLITH-VERSION-linux-x64.tar.gz` from [Releases](https://github.com/hexor8/monolith/releases) and unpack it.
3. Run `./install.sh` in the unpacked folder. It installs for your user only and never asks for root. `./install.sh --remove` uninstalls it and keeps your settings.

If MONOLITH won't start and the terminal mentions the SUID sandbox, your system blocks the sandbox Electron uses. Ubuntu 24.04 and newer do this for apps that aren't installed as a package. [Electron's notes](https://github.com/electron/electron/issues/42510) explain the choices.

## OpenCode 2

Install the CLI on PATH and reopen MONOLITH. Select **OpenCode** on the start screen. MONOLITH runs Mini with a private server per pane, a session ID for resume and the model you choose. The initial option follows your OpenCode configuration. Check it before sending anything. The model list comes from the CLI. Names ending in `-free` get a Free label. Other pricing is unknown. Some free models retain inputs for training. [Check model policies](https://opencode.ai/docs/console/models/) before sharing code.

The boss can request an OpenCode worker using a provider/model ID without an effort setting. The private server keeps each worker's team endpoint separate. MONOLITH passes it through process configuration and never adds `--auto`. Mini status and prompt detection are estimates based on visible terminal text. Check the terminal for permissions, errors and final results. If a prompt is unfamiliar, operate it manually.

## Usage and memory

In Studio, use the menu next to **Usage** to follow the focused agent or pin a provider and account. Click **Usage** for all readings. A missing reading means the provider did not report it.

- Claude keeps its three-minute cache and rate-limit backoff. A recent local PHASE reading may be reused. The fallback contacts Anthropic as described below. Conversation token counts come from the local transcript.
- Codex starts a short-lived `codex app-server` with the chosen account's own `CODEX_HOME`. Its read-only rate limit and usage requests can contact OpenAI. Windows and reset times come from the response. Lifetime tokens are shown when available. MONOLITH does not consume reset credits or open Codex credentials.
- OpenCode runs `stats --json --full --standalone` for local input and output totals and reported cost across models. It has no published percentage here. The CLI may contact configured services for model data. Free describes a selected model, not the entire usage history.
- The extra readings stay in memory for three minutes. There is no new account history file.

Right-click a completed Claude pane for **Sleep**. Click its card to resume. Under **Settings → Behaviour**, automatic sleep defaults to Off. A saved session, completed turn, empty prompt and no running command are required. MCP servers stop with the agent and start again when it wakes. Drafts, attachments, questions, team activity and detected background tasks block sleep. The boss stays awake. Codex and OpenCode stay awake because safe idle and resume cannot both be confirmed. **System** includes child processes.

## Dictation

**Settings → Behaviour** offers Automatic, Wispr Flow, System dictation and Off. Automatic prefers detected Wispr Flow. On Windows the fallback opens the message box and presses Win+H. Windows voice typing sends audio to Microsoft and can require Online speech recognition in Windows speech settings. On Mac the mic focuses the box and explains which shortcut to press. MONOLITH does not synthesize Mac keystrokes. Linux hides the mic.

## More than one account

Press **+ Add account** on the setup screen, or later in **Settings → Accounts**. Give the account a name if you like, such as `Work`, then sign in. There's no limit on how many you add for either tool.

**Use for new** picks the account new agents start on. To move one agent, open its pane menu and choose **Switch account…**. All account changes are manual.

Claude continues the same conversation on the other account. Codex keeps chats per account, so it starts a new conversation and the old one stays where it was.

When you add an account you can share settings and skills with your main one. For Claude this includes chat history. Logins are never shared.

Each extra account is a folder in your home folder: `.claude-NAME` or `.codex-NAME`. To remove one, close its agents and delete that folder in File Explorer.

## Let one Claude run the others

You can make one Claude pane the boss. You talk to it, and it opens other agents, gives them your orders and tells you when they finish.

1. Right-click an idle Claude card and choose **Set as boss**. Its pane restarts, so send or save any draft first.
2. Talk the job through. The boss can read and search files, but it can't edit them, run commands or start hidden subagents.
3. Give an order, such as “Start a Claude worker named Builder in this folder and give it the plan” or “Tell agent 2 to run the tests”. A new worker opens in its own pane, on your default account.
4. Ask for an agent's exact last reply or what is on its screen. On a card, **Show beside boss** puts the two panes side by side, and **Stop turn** interrupts that agent without closing it.

Workers can also message each other, for example “Have Builder ask Tester to check it”. Only agents the boss has given an order can do this; your other open agents are left alone. A message arrives when the other agent is idle, and the boss tells you how the conversation ended. Each order you give the boss allows 20 messages, so agents can't talk forever.

If you set up [DeepSeek](#deepseek), the boss can open DeepSeek workers too when you ask for one. DeepSeek charges per use.

When a worker finishes, hits a problem or needs a permission, the boss tells you once. It waits if you're typing, and may report several workers together. Answer permission questions in the worker's own pane. You can still type to any agent yourself; the boss doesn't report on those turns.

If a new worker opens in a folder Claude doesn't trust yet, it stops at Claude's trust question and your task isn't sent. Answer the question in that pane, then tell the boss to send the task again.

Right-click the boss to pause, resume or remove it. Pausing doesn't stop agents that are already working. After a restart the boss comes back, but orders and results that were still waiting are dropped, not sent again.

Before you use it:

- Workers keep their own permissions. If you turned permission prompts off, that applies to the workers a boss starts too.
- The boss can read every open Claude and Codex agent and send their text to Anthropic as part of its chat. Use it only when all the open projects may be shared that way.
- Workers that message each other see the names, folders and messages of the others on the boss's team. If one of them runs on Codex or DeepSeek, that text goes to OpenAI or DeepSeek.
- A message from another agent is a new turn for the agent that gets it, with that agent's own permissions. A worker that read something harmful could pass it on.
- The boss is told to act only on your orders. That is an instruction to a model, not a lock.
- It never changes accounts. If a worker hits a usage limit, you choose what to do.

## DeepSeek

Claude Code can run on DeepSeek's models with your own DeepSeek API key. To get **DeepSeek** as a choice next to Claude and Codex:

1. In your home folder, make a folder called `.claude-deepseek` with an empty file in it called `.monolith-account`.
2. In the same folder, make a `settings.json` and list the variables from [DeepSeek's Claude Code guide](https://api-docs.deepseek.com/quick_start/agent_integrations/claude_code/) under `env`, like this: `{"env": {"ANTHROPIC_BASE_URL": "https://api.deepseek.com/anthropic", "ANTHROPIC_AUTH_TOKEN": "your key"}}`. Add the model variables from the guide too. Your key is stored in that file, so don't share it.
3. Restart MONOLITH.

The name `deepseek` is kept for this, so don't use it for a normal Claude account.

## Give each agent its own copy of the project

Agents that work in the same folder can overwrite each other. On the start screen, open **Options** and tick **Own git worktree**. Each agent then gets its own folder in `PROJECT.worktrees`, next to your project, on its own branch called `monolith/NAME`.

- The project must be a git project with at least one commit. The copy starts from the last commit, so changes you haven't committed aren't in it. Neither are files git ignores, such as `node_modules` or `.env`.
- Claude may ask whether you trust the new folder.
- MONOLITH never merges or deletes these copies. When you're done, merge the branch yourself, then remove the copy with `git worktree remove FOLDER`.

**Show changes** in an agent's right-click menu lists everything that differs from the last commit, or from where its branch started, new files included. It only looks: it stages nothing and runs no programs from the project.

## Claude terminal colours

Open **Settings → Look → Claude terminal colours**.

- **Claude default** leaves the colours to Claude. This is what you get after updating, too.
- **MONOLITH 1.1** brings back the look of version 1.1: your accent colour, with your own messages highlighted.
- **Custom palette** lets you pick the 16 terminal colours, the text and the cursor. **Reset palette** resets only these.

Open terminals change right away, but Claude picks its theme when it starts, so open a new Claude pane to see the full change. Your custom colours stay saved when you switch. Text that Claude draws in an exact colour keeps that colour, and Codex and Chat aren't affected.

## What it does

- Drag a card or group heading to reorder it. Drag within a group to change pane positions. Right-click for keyboard-friendly moves.
- Click the clock for recent and recently closed chats. Click again to return.
- Up to four equal panes at once, or split them however you like. Save a layout and open it again later.
- Shows which Claude agents are working, finished or waiting for your approval.
- Claude panes can switch between the terminal and an easier-to-read chat view.
- Paste or drop images into Claude's message box.
- One line sums up all agents: how many are working, finished, ready or need you.
- Shows how many tokens a Claude conversation has used so far, in the card's details. Subagents aren't counted.
- Tells you when a new version is out.
- Shows each Claude account's 5-hour and weekly usage, plus CPU and memory.
- Your panes come back after a restart. An unpaused boss resumes automatically.
- Change the colours, font, size, background picture or video, and transparency in Settings.
- Can open when Windows starts. This is off until you turn it on.

| Keys | Action |
| --- | --- |
| Ctrl+T | New agent |
| Ctrl+K | Commands |
| Ctrl+Shift+J | Chat or Terminal |
| Ctrl+, | Settings |
| Ctrl+B | Sidebar |
| Ctrl+Alt+arrows | Move between panes |
| Ctrl+Shift+M | Maximize a pane |
| Ctrl+Shift+F | Find |
| Shift+drag | Select text while Claude has the mouse |

## Permissions

Claude and Codex ask before they run things, as usual. Two switches in **Settings → Behaviour** turn that off: **Codex Full Access** and **Skip permission prompts**. Both are off by default. With them on, an agent can run any command and change any file without asking you. You are responsible for what your agents do.

## Your data

- Sign-in happens inside the official Claude and Codex tools. MONOLITH never asks for a password.
- To show usage, MONOLITH reads the login Claude Code saved on your PC and sends it to `api.anthropic.com`, nowhere else. That usage address isn't documented, so the bars may stop working one day.
- Each time it starts, the installed app asks GitHub for the newest version number. It sends nothing about you or your agents, and downloads nothing.
- MONOLITH has no analytics and no server of its own. The CLIs contact their own services.
- Chats stay where the CLIs save them. MONOLITH's settings and layouts are in `%APPDATA%\MONOLITH`, `~/Library/Application Support/MONOLITH` on a Mac, or `~/.config/MONOLITH` on Linux. Uninstalling leaves that folder in place; delete it to start fresh.
- Agent status arrives through a local address (`127.0.0.1`) protected by a random key.

## If something goes wrong

**"Not installed on this PC", but it is.** Press **Check again**. If that doesn't help, close MONOLITH and open it again.

**Codex says Connected, never Finished.** Connected means Codex is running. MONOLITH can tell when Codex finishes a turn only if Node.js is installed in its usual place, `C:\Program Files\nodejs`, or on your PATH on a Mac or Linux. The card then shows **Finished · New** until you open that pane. Without it, MONOLITH judges from the screen, only for orders the boss sent, and marks the result **Finished (estimated)**. For the panes it opens, MONOLITH uses Codex's `notify` setting, so a `notify` program of your own won't run there. Your Codex settings file isn't changed.

**Usage says Rate limited.** The bars update again after a while. Your agents aren't affected.

Found a bug? [Open an issue](https://github.com/hexor8/monolith/issues). Leave out logins and private chats. For a security problem, use **Report a vulnerability** on the repository's Security tab.

## Build it yourself

You need Windows, a Mac or Linux, and Node.js 22 or newer.

```
npm ci
npm run sandbox   # try it with fake agents and a throwaway home folder
npm run check     # tests
npm run dist      # builds the installer into dist/
npm start         # runs it with your real accounts
```

It's Electron, xterm.js and node-pty with plain JavaScript and no build step.

On a Mac:

```
npm ci
chmod +x node_modules/node-pty/prebuilds/darwin-*/spawn-helper
npm run dist:mac                                 # builds both .dmg files into dist/
```

On Linux, node-pty has to be compiled, so you also need Python 3, make and a C++ compiler:

```
npm ci
node node_modules/electron/install.js            # npm may skip this step
(cd node_modules/node-pty && npx node-gyp rebuild)
npm run dist:linux                               # builds the tar.gz into dist/
```

## Credits

- [Gab (@gab496218-ui)](https://github.com/gab496218-ui): the Linux version, DeepSeek as its own choice, and agents messaging each other ([#1](https://github.com/hexor8/Monolith/pull/1)); a git worktree per agent, Show changes, the status line, token counts and the new version notice ([#2](https://github.com/hexor8/Monolith/pull/2)).

## Licence

[MIT](LICENSE)
