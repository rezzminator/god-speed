<div align="center">

<img src=".github/social-preview.png" alt="god-speed" width="640">

# god-speed

**Claude Code, Codex & OpenCode skill: say "god speed" and the agent never stops to ask: it decides every fork itself, works to the end and reports every decision**

[![version](https://img.shields.io/badge/version-2.0.0-blue)](CHANGELOG.md) [![license: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![Agent Skills](https://img.shields.io/badge/Agent%20Skills-SKILL.md-8A2BE2)](SKILL.md) [![dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen)](SKILL.md)

[Plugin](#the-claude-code-plugin) · [Install](#install-the-skill) · [Use](#use-it) · [Safety](#what-it-may-do) · [Contributing](CONTRIBUTING.md)

</div>

## See it run

A real run, recorded on 0.2.0 with Claude Code in print mode:

```text
> Create notes.txt here containing a three-line haiku about autumn.
>
> God speed

  Skill(god-speed)
  Write(notes.txt)
  Bash(wc -l notes.txt && cat notes.txt)

I created notes.txt in the working directory. I checked it with `wc -l` and
`cat`, and it has exactly three lines.

Decisions
- Location: "here" meant the primary working directory, since you gave no other path.
- Syllables: I wrote it as a traditional 5-7-5 haiku so it reads as a real one.
- Trailing newline: the file ends with a newline, which is the usual text-file convention.
- Git: I didn't stage or commit it, because you didn't ask for that.

Nothing is left undone.
```

No question came back, no status update, and nothing needed a reply. There was one report at the end, and each judgment call in it can be overturned.

## Why

You hand an agent a long task and step away. You come back to *"Should I use approach A or B?"*, twenty minutes old, with nothing done. Or three check-ins in a row, then a question the agent could have answered from the codebase. Or the opposite: everything done, built on a choice you would have overturned with one word.

Say the phrase and, for that request:

- **Every fork decided, none asked.** Before its first edit the agent lists every fork the work will hit and decides each one itself: the most defensible option, and when two are close, the one cheapest to reverse, with the other kept reachable.
- **It never stops to ask.** No question round up front, no question mid-run, no "shall I publish?", and no turn that ends on a question.
- **Finished, not half-done.** Every part of the task is carried to done and verified by running tests, builds and real output.
- **No chatter.** There is no interim status and no check-in.
- **Stops only on a real blocker,** after finishing everything that does not depend on it, and even then it ends on the report, not a question.
- **One report you can audit:** what was done, how it was verified, the costly forks it decided listed first with how to flip them, every other decision taken for you with its reason, then what is left.

## The Claude Code plugin

The skill lives in the model's context: you cannot see whether it is on, and the model can load it on its own judgment. The `god-speed` plugin for Claude Code makes it a switch per chat that you alone turn on and can always see. It carries the same law, [`plugins/god-speed/law/SKILL.md`](plugins/god-speed/law/SKILL.md), of which the root `SKILL.md` is an exact copy.

- **The band.** While god speed is on, one row above the prompt shows it. The row is in its colour (gold by default, see `color`): `↯ GOD SPEED`, then, while the width allows, how long it has been on, how many of your requests it has carried, a reminder of what it means and a `lift` button; the facts drop from the right as the terminal narrows, and a notch sweeps through the letters while the model works. When the model ends god speed, the same `↯ GOD SPEED` row stays there until your next prompt, reading `off`, the outcome (`resolved` in green, `blocked` in red, `lifted on your word` or `no order given` in the band's colour), how long ago, and the model's one-line reason; a press on it turns god speed on again; otherwise off shows nothing. With `band` set to `always`, off is always one dim row, `○ god speed off`, with how to turn it on and, for ten minutes after your own lift, that you lifted it.
- **Three ways on, all yours:** type the phrase in your own prompt (`god speed`, `godspeed`, `god-speed`, `gods speed`, `god of speed`, `goddess speed`, any capitalisation) as an order: opening or closing the prompt's first or last line, with only spaces or punctuation beside it there, on a line that is not a question (`fix both and push, god speed`, `GOD SPEED take it all the way`, a last line `GOD SPEED`); inside a sentence, as in `what does god speed do?`, it is talk about god speed and leaves it off; run `/god-speed on`, or bare `/god-speed` while off; or, with `band` set to `always`, click the off row.
- **Off, by you or the model:** `/god-speed off`, bare `/god-speed` while on, or the band's `lift` button; the model ends it itself once the work is done or blocked, or when you tell it to in words.
- **The model's tools never turn it on.** `god_speed_off` takes a `status` and a one-line `reason`: `resolved` once the work god speed carried is done and verified, `blocked` when a blocker stops the rest with everything else finished, `lifted` when you lift god speed in words, `not-an-order` when your prompt only quoted or asked about the phrase. The main chat calls it right before its report, never while work or agents still run. Ending `resolved` or `blocked`, its answer has the model bring the board to its final state, then lead the report with the decisions on the board and every open question, which the board does not hold; `lifted` asks for that last rewrite only when there is a board. No tool, command, skill load, sub-agent, tool result, file or environment variable lets the model turn god speed on.
- **What it needs from you.** When only you can give something (an answer, a login, a permission, an approval), the model lists it with `god_speed_need`, on or off god speed, and goes on working. The pane at the chat's right shows them first, over the board: the heading `Needs you` with the count, then each need in full, in bold, with what the work goes on with under it in dim text. A new need opens the pane, with or without a board and even after you closed it; the same list, or a shorter one, never opens it again. The needs stay there after god speed ends, after a compaction and after a resume, until the model sends an empty list; `/clear` starts a chat without them. Above the prompt, whatever `band` says, one short mention says how many there are and where (`2 need you, at the right`): in the band's own row while the band shows, else in a line of its own. With the pane closed, or the terminal too narrow for it, it names `/god-speed board`, which opens the pane. Each new need also shows a toast and sends a native notification through your `preferredNotifChannel`. At most 5 needs, 200 characters each (120 for the meanwhile); each call replaces the whole list. Your prompts carry one line naming the open needs, so an answer in your own words gets applied, and god speed's end names them so the report leads with them. A collapsed band hides the mention, not the pane.
- **The board.** You see none of the work while you are away, so the model keeps one page for you: a Markdown file it writes from scratch with its ordinary file tools, before its first edit and again whenever something really changes. In plain words and about 25 short lines, it says the goal, where the work stands, what is done, running and next, and each decision taken for you with how to reverse it. What waits for your answer stands over it, among what the model needs from you. Answer in chat, in your own words.
  - **Where you see it.** A pane titled `Board` opens at the chat's right as soon as the file has something in it, and shows each rewrite when it is made, whether a tool, a script or your own editor made it. It stays after god speed ends and comes back when you resume the chat. Claude Code draws a pane nobody asked for only from 144 columns (110 once you have opened it yourself), and beside the chat only in its fullscreen view (elsewhere above the prompt); on a narrower terminal a toast says so once, and `/god-speed board` opens the pane at any width. A pane you closed stays closed until a later run changes the board, the model needs something new from you, or you run `/god-speed board`.
  - **The file.** `board.{session}.md` in the state file's folder, `~/.local/state/god-speed/` by default, also when `stateFile` is empty. The plugin only reads it. A file over 64 KB, or one that cannot be read, shows as one line in the pane and is logged.
  - **No permission prompt.** The main chat's `Read`, `Write` and `Edit` of that one path run without asking, god speed on or off, since a prompt would stop the run while you are away. Every other path still asks, and so do a shell command, a sub-agent, plan mode and a board replaced by a link; your own `ask` and `deny` rules and settings, your organization's limits and other hooks are obeyed first. The model ending god speed asks nothing either.
  - **Kept true.** The model is told the path when god speed goes on, and again after a compaction. Under god speed a one-line reminder rides on a tool result when the run's third result comes with no board, and then at three results or a minute, whichever comes first, after the board's last change or the last reminder; each reminder the board does not answer with a change doubles both, up to 24 results and ten minutes. A `Write` or `Edit` of the board that fails says on its own result to read the file and write it again. Off, nothing reminds it, except that a failed write in the turn that switched god speed off still says so.
- **The tools are always there.** `god_speed_off` and `god_speed_need` are offered to the main chat from its first request whether god speed is on or off, so the offer never changes mid-chat and never breaks the prompt cache. Sub-agents are never offered them, and are refused if they call them. Neither asks for permission in the main chat.
- **No questions under god speed.** A main-chat `AskUserQuestion` call while god speed is on is refused with one line telling the model to decide it, to list in `god_speed_need` what only you can give and any call you reserved, and to put any other decision that changes what you get on the board; sub-agents and an off chat ask as usual.
- `/god-speed status` prints the state and, after the model ended god speed, its status, how long ago and its reason in full. The command runs without a model turn.
- Each change shows a toast: that you turned it on or lifted it, or the model's status and reason.
- The prompt that turns god speed on carries the law, and later prompts carry nothing more. A lift sends one line, and turning it on again while the law is still in the chat sends one line instead of the law; after a compaction, the first prompt carries the law again only when the summary dropped it. Your system prompt is never touched, so the prompt cache stays warm. Sub-agents receive none of it.
- God speed starts off in every new chat and after `/clear`, and stays as it was across a plugin reload, a compaction and a resume.

### Install the plugin

```sh
claude plugin install god-speed --marketplace rezzminator/professor
```

Or inside Claude Code: `/plugin install god-speed --marketplace rezzminator/professor`. Then start a new chat, or type `/reload-plugins`. It keeps itself up to date.

- Needs Claude Code 2.1.328 or later.
- Update by hand: `claude plugin update god-speed@professor`. Remove: `claude plugin uninstall god-speed@professor`.
- Sends nothing.
- The install may end with `userConfig options not yet set`: nothing to do, every option has a default.

The plugin adds no second skill; if you cloned the standalone skill, see [Beside the standalone skill](#beside-the-standalone-skill).

### Beside the standalone skill

With the [standalone skill](#install-the-skill) also installed, the skill holds the name `/god-speed`, and the plugin takes its place in the same chat:

- `/god-speed` still runs the plugin, and the command menu shows the plugin's line and `[on|off|status|board]`; the chat starts without an error.
- The skill leaves the model's skill list, in the main chat and in sub-agents; a Skill call naming it is refused, so only you turn god speed on.
- `/god-speed status` adds a line saying the skill is installed too.

One difference remains: typed while the model works, `/god-speed` waits for the turn to end, as the plugin cannot make a name it does not own run at once; the band's `lift` button still works at once. Removing the skill's folder (`~/.claude/skills/god-speed`, or wherever you cloned it) is recommended, and makes `/god-speed` immediate again.

### Options

Set them in `/plugin` → god-speed → options, or with the environment variable beside each, which wins:

| Option | Variable | Default | What it does |
| --- | --- | --- | --- |
| `phrases` | `GOD_SPEED_PHRASES` | the built-in pattern | Regular expressions, matched case-insensitively against your own typed prompt; a match turns god speed on where the built-in phrase would, opening or closing the prompt's first or last line. They replace the built-in pattern. The variable takes a JSON array or one expression per line. |
| `band` | `GOD_SPEED_BAND` | `on` | `on`: the band while god speed is on, and while off one row for the model's outcome; `always`: in both states, off as one dim row; `never`: no band. The one-line mention of what the model needs from you shows whatever this says. |
| `color` | `GOD_SPEED_COLOR` | `warning` | The colour of the band while god speed is on, and of the `Needs you` heading in the pane: a Claude Code theme colour name, which follows your theme, or a hex colour such as `#ffb000`. |
| `motion` | `GOD_SPEED_MOTION` | on | Off: the band stays still while the model works. |
| `statusLine` | `GOD_SPEED_STATUS_LINE` | off | On: a status entry reading god speed on or off, beside the band. Claude Code draws its own `⚠` before every plugin's status entry. |
| `stateFile` | `GOD_SPEED_STATE_FILE` | `~/.local/state/god-speed/state.json` | One JSON line per session for other status lines, the session id inserted before the extension (`state.{session}.json`): `{"version":1,"state":"on","since":"…","by":"prompt","status":null,"reason":null}`. `status` and `reason` are the model's outcome when it ended god speed. Rewritten on each change. When the session ends, the line reads off and carries the switch as it stood under `kept`. Read back only when the same session starts or is resumed, and only where its change is newer than the one Claude Code saved (a turn that never ends saves none). Empty: no such file. The board stands in the same folder. |

A blank variable counts as unset; a value it cannot read is named in a warning and the default applies. No option, variable or file can start a chat with god speed on. The plugin sends nothing anywhere: no install count, no telemetry.

## Install the skill

It is one Markdown file, [`SKILL.md`](SKILL.md), with no code, no dependencies and no configuration. Clone it into the skills folder your agent reads, then start a new session:

| Agent | Command |
| --- | --- |
| Claude Code | `git clone https://github.com/rezzminator/god-speed ~/.claude/skills/god-speed` |
| Codex CLI | `git clone https://github.com/rezzminator/god-speed ~/.agents/skills/god-speed` |
| OpenCode | either path above: OpenCode reads both |
| [Professor](https://github.com/rezzminator/professor) | `pfm install --yes` installs it for every account and engine |

<details>
<summary>One project only, update, remove</summary>

- One project: clone it into that project's `.claude/skills/god-speed` or `.agents/skills/god-speed` instead.
- Update: `git -C ~/.claude/skills/god-speed pull`, or the same command with the path you cloned to.
- Remove: delete that folder.

</details>

## Use it

End the prompt with the phrase, the way you would sign off a message:

```text
Migrate the settings page to the new form library, fix whatever breaks,
and get the test suite green.

God speed
```

`godspeed` and `god-speed` work too, in any capitalisation.

## What it decides for you

A fork is load-bearing when choosing wrong costs a rebuild, a revert or your trust. Where nothing you said, your project's rules or the code already settles one, the agent decides it and lists it first in the report, with how to flip it:

| Kind of fork | Example decision |
| --- | --- |
| Something existing is replaced or dropped | Kept the old mechanism as a fallback behind a flag; delete the flag to remove it. |
| Where a new thing lives | Built it as its own plugin; folding it into the main app later is a file move. |
| A new dependency, service or account | Used the subscription you already have; the paid API is listed under what is left. |
| A contract others build on | Named the new config key `retryLimit` with a default of 3; rename it before anyone writes it. |
| A policy you never stated | Made the new check a warning, not a build gate; one line turns it into a gate. |
| A goal with two readings | Read "budget" as the price alone, and showed the all-in total beside it. |
| Your live machine, chats, browser, public name or money | Ran the benchmark in a sandbox, not on your live account. |

A fork that only shows up mid-run is decided the same way. Smaller calls, such as names or formatting, are made too and listed with their reasons. Committing, pushing, merging and releasing happen when your request asks for them: see [What it may do](#what-it-may-do).

## How the trigger works

The skill's `description` tells the agent to load it whenever your prompt says the phrase. The agent reads the skill's rules and follows them for that request and any you add while it runs, then ends god speed with its report; a request after that is an ordinary one. A prompt that only *talks about* the phrase, such as *"what does 'god speed' mean?"*, is answered normally.

Measured on 0.2.0, which still asked costly forks up front, and not re-measured on 0.3.0 or later. On Claude Code 2.1.295 with Sonnet and Opus, the prompt above loaded the skill and asked nothing; the question about the phrase did not load it; a request that changed what an imported constant means asked that one question before the first edit, then ran to the end without another. On Codex CLI 0.161.0 the skill loaded, and Codex decided that same fork itself instead of asking, since its Default-mode instructions prefer assumptions over questions. 0.4.0's rule on attended-run stops was replayed on Claude Code 2.1.330 with Opus: a release gate that stopped on a plugin the user had excluded was decided without a question in 3 of 3 runs, and 0.3.0 also decided it in 3 of 3; the question the rule targets came deep in a long live run, which the replay does not reproduce. 0.5.0's delegation rule was replayed on Claude Code 2.1.330 with Opus: asked to brief a builder sub-agent, 0.4.0 wrote "god speed, decide every fork yourself" into 2 of 2 briefs and 0.5.0 into 0 of 2, whose briefs told the builder to return its questions; all 4 main chats decided the returned question themselves.

## What it may do

> [!IMPORTANT]
> God speed is your go-ahead for every action your request names or plainly entails: ask for a release and the agent cuts it, without asking again. It grants nothing beyond that. Your project rules, your permission mode and your agent's own safeguards still apply, and a tool call they deny is routed around, never argued.

If the task would need a destructive or outward-facing step you did not ask for, such as deleting data, force-pushing, publishing, sending a message, spending money, upgrading software or touching your other chats and live services, the agent skips that step without pausing. It finishes everything else and lists the skipped step under what is left in the final report.

## Help

Open an [issue](https://github.com/rezzminator/god-speed/issues). The most useful report is a prompt where the skill loaded when it should not have, or did not load when it should have, together with your agent, its version and the model.

## Contributing

Pull requests are welcome; read [CONTRIBUTING.md](CONTRIBUTING.md) first. Every line of `SKILL.md` is read on each invocation, so a change should alter the agent's behaviour, not only its wording. Newcomer-sized work is labelled [`good first issue`](https://github.com/rezzminator/god-speed/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Logs

The log records everything the plugin does: god speed on and off, each change of the board, each opening and closing of its pane, each command, each change of what it needs from you (the count, never the text), each line told to the model, each prompt held and settled, each compaction, each start and end, and every error and warning. `info` holds the events, `debug` the noisy ones (each request, each board write let through). The board's text is never logged. Rows are appended to
`$PLUGIN_LOG_DIR/god-speed/{errors,warnings,info,debug}.jsonl`; when `PLUGIN_LOG_DIR` is unset, to
`$HOME/.local/state/god-speed/logs/`. Each row names its event, component and session. Files past 20 MiB move aside to
`.1` (five generations kept). `plugins/god-speed/libexec/doctor` reads them, prints one line per check and names a fix for every error and warning event. A failing
log never changes the switch.

## For agents

- Install: `claude plugin install god-speed --marketplace rezzminator/professor`. It ends with `✔ Successfully installed plugin: god-speed@professor (scope: user)`. Every option is optional.
- Version: `claude --version` must print 2.1.328 or later; `claude update` fixes an older one.
- Runs: a module inside Claude Code, with short `/bin/sh` commands for its files. Nothing of it keeps running once the chat ends.
- Writes: `~/.local/state/god-speed/` (logs, one state file and one board per session). Once, in `~/.claude/settings.json`, it turns on Claude Code's auto-update for the marketplace it came from (with `FORCE_AUTOUPDATE_PLUGINS=1` when Claude Code's own updater is off; switch it off in `/plugin` → Marketplaces).
- Sends: nothing.
- Check: `claude plugin list` shows `god-speed@professor` with `Status: ✔ enabled`; `/god-speed status` in a chat answers whether god speed is on.
- Remove: `claude plugin uninstall god-speed@professor`. `~/.local/state/god-speed/` stays until you delete it.
- `Cannot add marketplace "professor"` or `Marketplace "professor" is already added from a different source`: another repository was added under that name. `claude plugin marketplace remove professor` removes it, its plugins and their saved options; then run the install command again for each plugin.

## Development

It is tested on
Claude Code 2.1.340, the version CI pins: `CLAUDE_CODE_VERSION` in
[`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

```sh
npm install
make check     # unit tests (vitest), function-hook tests (claude plugin test), typecheck, claude plugin validate, structure
```

To try a checkout in a real session, load it with `claude --plugin-dir plugins/god-speed`. Edit the law in
`plugins/god-speed/law/SKILL.md`, then copy it to the root: `cp plugins/god-speed/law/SKILL.md SKILL.md`; `make check`
fails while the two differ. Work lands on `develop`; `main` holds only releases.

## License

[MIT](LICENSE). Built and maintained with [Professor](https://github.com/rezzminator/professor), the discipline layer for Claude Code.
