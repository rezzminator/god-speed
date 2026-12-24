<div align="center">

<img src=".github/social-preview.png" alt="god-speed" width="640">

# god-speed

**Claude Code, Codex & OpenCode skill: say "god speed" and the agent never stops to ask: it decides every fork itself, works to the end and reports every decision**

[![version](https://img.shields.io/badge/version-1.3.0-blue)](CHANGELOG.md) [![license: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![Agent Skills](https://img.shields.io/badge/Agent%20Skills-SKILL.md-8A2BE2)](SKILL.md) [![dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen)](SKILL.md)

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

- **The band.** While god speed is on, one row above the prompt shows it. The row is in its colour (gold by default, see `color`): `↯ GOD SPEED`, then, while the width allows, how long it has been on, how many of your requests it has carried, a reminder of what it means and a `lift` button; the facts drop from the right as the terminal narrows, and a notch sweeps through the letters while the model works. When the model ends god speed, the same `↯ GOD SPEED` row stays there until your next prompt, reading `off`, the outcome (`resolved` in green, `blocked` in red, `lifted on your word` or `no order given` in the band's colour), how long ago, and the model's one-line reason; a press on it turns god speed on again; otherwise off shows nothing, except one row while a question or a decision to review still waits and the Sticky pane is closed: `↯ god speed · 1 needs you · 5 to review · press to open`, where a press opens the pane. While on, and in the outcome row, the band also says what is left for you, `2 need you` (questions waiting) and `3 to review` (decisions you have not answered); a press on either opens the pane. With `band` set to `always`, off is always one dim row, `○ god speed off`, with what waits, how to turn it on and, for ten minutes after your own lift, that you lifted it.
- **Three ways on, all yours:** type the phrase in your own prompt (`god speed`, `godspeed`, `god-speed`, `gods speed`, `god of speed`, `goddess speed`, any capitalisation) as an order: opening or closing the prompt's first or last line, with only spaces or punctuation beside it there, on a line that is not a question (`fix both and push, god speed`, `GOD SPEED take it all the way`, a last line `GOD SPEED`); inside a sentence, as in `what does god speed do?`, it is talk about god speed and leaves it off; run `/god-speed on`, or bare `/god-speed` while off; or, with `band` set to `always`, click the off row.
- **Off, by you or the model:** `/god-speed off`, bare `/god-speed` while on, or the band's `lift` button; the model ends it itself once the work is done or blocked, or when you tell it to in words.
- **The model's tool turns it off only.** `god_speed_off` takes a `status` and a one-line `reason`: `resolved` once the work god speed carried is done and verified, `blocked` when a blocker stops the rest with everything else finished, `lifted` when you lift god speed in words, `not-an-order` when your prompt only quoted or asked about the phrase. The main chat calls it right before its report, never while work or agents still run. Ending `resolved` or `blocked`, its answer lists, one line each, every ruling logged since god speed last went on and every question still pinned, and tells the model its report leads with them; with no ruling logged in that run it refuses the end, naming `god_speed_ruling`, unless the call says `noRulings: true` (no ruling was taken). `lifted` and `not-an-order` end without that. No tool, command, skill load, sub-agent, tool result, file or environment variable lets the model turn god speed on.
- **The sticky.** A question you reserved, or a decision that is hard to reverse and was taken without your word, is not left somewhere up a long transcript: the model decides it meanwhile, logs that ruling with the question attached (`god_speed_ruling` with `question`), which pins it, and keeps working. A pane titled `Sticky` opens at the chat's right with the first item: each pinned question is an open card at the top, hardest to undo first (see The rulings); opened unasked, it shows once the terminal is 144 columns wide (110 for a pane you opened before). Answer in chat, or press `answer` on the card, which starts your answer in the prompt (`About "Port choice" (S1): `) for you to finish and send; the model applies it and takes the item off with `god_speed_answer`, saying whether you kept or flipped its ruling. While god speed is on, the band says `2 need you`. The sticky is kept with the chat like the switch: a resume reopens the pane, after a compaction the model is told what is still on it, and a new chat or `/clear` starts empty. A discussion you left open when your prompt turned to other work is pinned the same way in that turn, so it waits for you in the pane. The model logs, pins and takes items off with god speed on or off. Off, logging never turns it on, the model still asks you at forks, a question that blocks the work is asked with `AskUserQuestion`, and only a point you may settle later is pinned.
- **The rulings.** Only a decision that changes what you get is logged, as the model takes it, with `god_speed_ruling`; a name, a format, a flag, a default nobody sees, where a file lives, how a test is set up or git mechanics are craft and never logged. The call takes `kind` (`scope`: built more, less or other than asked; `outward`: something left the machine or others see it; `loss`: something deleted or overwritten that cannot come back as it was; `spend`: money, paid runs or agents beyond the ask; `unchecked`: a check skipped or a claim shipped unverified; `behaviour`: what the product's users see or feel; `foundation`: a contract, schema or design other work builds on), `name` (a title of 2 to 4 words, 32 characters), `asked` (what you asked for or would assume, 80 characters), `did` (what the model did instead, 120), `undo` (the words you say to reverse it, or what is gone, 80), `reversal` (`step`: one step, nothing lost; `rework`: hours of work or money; `never`: cannot be reversed) and, optional, `question`, which pins the ruling for your answer. A call missing one of them, or past twice a limit, is refused with one line saying why; a field over the length its schema shows is still logged up to twice that, so a slightly long entry is not lost. At its first tool result of a run with no ruling logged, the plugin reminds the model once to log a decision when it settles it, before acting. Taking a pinned item off, the model records whether you kept the ruling or flipped it.

  The pane reads as an index. Its head says what is left for you, `1 needs you · 5 to review`, or `Nothing waits on you`. Below it come the pinned questions as open cards, then every decision still standing, one row each: its title, at the right what it touches in the kind's colour (or `costly to undo` / `cannot be undone` in its place), and under the title what you got, whole. They run cannot be undone, then costly to undo, then the rest, newest first within each, with a rule between rows. A press on a row opens it to a card (`you asked`, `you got`, `to undo`, or `now gone` where nothing reverses it, how long ago, and its buttons); `dismiss`, or a second press on the title, folds it back to its row and settles nothing. Decisions you answered fold behind one line, `▸ 3 settled`, which a press opens. When rows run short the rules go first, then the line of what you got, and past that the pane scrolls; no question or outcome is cut. A ruling pinned with an item still waiting shows only with that item, here and in what the model is told after a compaction, and the pane stays open while it holds a question or a decision. The log is a file, append-only and never rewritten: `rulings.{session}.jsonl` in the state file's folder (`~/.local/state/god-speed/` by default, also when `stateFile` is empty), one JSON line an entry, `{"at":"…","id":4,"kind":"scope","name":"…","asked":"…","did":"…","undo":"…","reversal":"rework","sticky":2}` and `{"at":"…","kind":"answer","ruling":4,"verdict":"flipped","outcome":"…"}`. It outlasts a compaction and `/clear`; a line written before the structured fields (`"kind":"ruling"` with one `text`) still reads as a dim `note` ruling that reverses in `step`, its sentence shown as `did`, and an older line without a name is listed by its first four words. A line that does not parse is skipped and counted in the plugin log. Only the main chat may log a ruling, god speed on or off; the reminder to log runs only while it is on.
- **Reset.** While the pane holds a ruling or a pinned question, `Reset` sits under them; a press turns it into `Clear all? press again`, and a second press within five seconds clears every ruling and pinned question of this chat, leaving god speed as it was and the numbers going on (`R15` after a cleared `R14`). The log stays append-only (a `reset` line), and your next prompt tells the model once what went, that a cleared question was withdrawn without an answer and that it should not log or report them again.
- **Answer by a press.** `keep` on a card logs that the decision stands; `keep all 5` logs it for every decision left to review. `undo` puts the decision's own undo words in your prompt, after anything you typed (`Undo "Export only" (R4): build the import too`), and nothing is reversed or logged until you send it: the model then does it and the log marks the decision undone. Several undos stack in one prompt. A decision that cannot be undone has no `undo`. The model is told of a question you answered by a press with your next prompt or its next tool result, so it never asks again. `/god-speed decisions` opens the pane whenever you want it.
- **In the transcript.** The three tools' calls show as readable rows instead of raw arguments: `Decided for you · Port 8080` with what you got beneath, `Needs you · …` with the question while one waits, `You kept · …` or `You undid · …` once answered; a press opens the card with its buttons. The end of god speed is a receipt: the outcome and reason, then every decision of the run, the waiting ones first, each opening to the same card, with `keep all`. The full view (ctrl+o) keeps the complete call and result.
- **The tools are always there.** The three tools, `god_speed_off`, `god_speed_ruling` and `god_speed_answer`, are offered to the main chat from its first request whether god speed is on or off, so the offer never changes mid-chat and never breaks the prompt cache. Sub-agents are never offered them, and are refused if they call one. Their definitions together stay under 3,700 characters, a test holds it.
- **No questions under god speed.** A main-chat `AskUserQuestion` call while god speed is on is refused with one line telling the model to decide it, log it when it is a ruling, and attach the question only when you reserved the call or the ruling is hard to reverse; sub-agents and an off chat ask as usual.
- `/god-speed status` prints the state and, after the model ended god speed, its status, how long ago and its reason in full. The command runs without a model turn.
- Each change shows a toast: that you turned it on or lifted it, or the model's status and reason.
- The prompt that turns god speed on carries the law, and later prompts carry nothing more. A lift sends one line, and turning it on again while the law is still in the chat sends one line instead of the law; after a compaction, the first prompt carries the law again only when the summary dropped it. Your system prompt is never touched, so the prompt cache stays warm. Sub-agents receive none of it.
- God speed starts off in every new chat and after `/clear`, and stays as it was across a plugin reload, a compaction and a resume.

### Install the plugin

```sh
# 1. Turn on function hooks
export CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1

# 2. Install
claude plugin marketplace add rezzminator/professor
claude plugin install god-speed@professor
```

`CLAUDE_CODE_ENABLE_FUNCTION_HOOKS` also works in the `env` block of `settings.json`. The plugin adds no second skill; if you cloned the standalone skill, see [Beside the standalone skill](#beside-the-standalone-skill).

> **Early access.** This plugin is built on Claude Code's function hooks,
> an early-access surface that may change between releases. It is tested on
> Claude Code 2.1.340, the version CI pins: `CLAUDE_CODE_VERSION` in
> [`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

### Beside the standalone skill

With the [standalone skill](#install-the-skill) also installed, the skill holds the name `/god-speed`, and the plugin takes its place in the same chat:

- `/god-speed` still runs the plugin, and the command menu shows the plugin's line and `[on|off|status|decisions]`; the chat starts without an error.
- The skill leaves the model's skill list, in the main chat and in sub-agents; a Skill call naming it is refused, so only you turn god speed on.
- `/god-speed status` adds a line saying the skill is installed too.

One difference remains: typed while the model works, `/god-speed` waits for the turn to end, as the plugin cannot make a name it does not own run at once; the band's `lift` button still works at once. Removing the skill's folder (`~/.claude/skills/god-speed`, or wherever you cloned it) is recommended, and makes `/god-speed` immediate again.

### Options

Set them in `/plugin` → god-speed → options, or with the environment variable beside each, which wins:

| Option | Variable | Default | What it does |
| --- | --- | --- | --- |
| `phrases` | `GOD_SPEED_PHRASES` | the built-in pattern | Regular expressions, matched case-insensitively against your own typed prompt; a match turns god speed on where the built-in phrase would, opening or closing the prompt's first or last line. They replace the built-in pattern. The variable takes a JSON array or one expression per line. |
| `band` | `GOD_SPEED_BAND` | `on` | `on`: the band while god speed is on, and while off one row for the model's outcome, or a question or decision waiting unseen; `always`: in both states, off as one dim row; `never`: no band. |
| `color` | `GOD_SPEED_COLOR` | `warning` | The band's colour while god speed is on: a Claude Code theme colour name, which follows your theme, or a hex colour such as `#ffb000`. |
| `motion` | `GOD_SPEED_MOTION` | on | Off: the band stays still while the model works. |
| `statusLine` | `GOD_SPEED_STATUS_LINE` | off | On: a status entry reading god speed on or off, beside the band. Claude Code draws its own `⚠` before every plugin's status entry. |
| `stateFile` | `GOD_SPEED_STATE_FILE` | `~/.local/state/god-speed/state.json` | One JSON line per session for other status lines, the session id inserted before the extension (`state.{session}.json`): `{"version":1,"state":"on","since":"…","by":"prompt","status":null,"reason":null}`. `status` and `reason` are the model's outcome when it ended god speed. Rewritten on each change and never read back. Empty: no file. |

A blank variable counts as unset; a value it cannot read is named in a warning and the default applies. No option, variable or file can start a chat with god speed on. The plugin sends nothing anywhere: no install count, no auto-update, no telemetry.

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

| Kind of fork | Example ruling |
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

The log records everything the plugin does: god speed on and off, each decision logged, refused or answered, each press and pane opening, each command, each line told to the model, each prompt held and settled, each compaction, each start and end, and every error and warning. `info` holds the events, `debug` the noisy ones (each request, each fold), and the rows of a decision hold its title, what was done and the question. Rows are appended to
`$PLUGIN_LOG_DIR/god-speed/{errors,warnings,info,debug}.jsonl`; when `PLUGIN_LOG_DIR` is unset, to
`$HOME/.local/state/god-speed/logs/`. Each row names its event, component and session. Files past 20 MiB move aside to
`.1` (five generations kept). `plugins/god-speed/libexec/doctor` reads them, prints one line per check and names a fix for every error and warning event. A failing
log never changes the switch.

## Development

```sh
npm install
make check     # unit tests (vitest), function-hook tests (claude plugin test), typecheck, claude plugin validate, structure
```

To try a checkout in a real session, load it with `claude --plugin-dir plugins/god-speed`. Edit the law in
`plugins/god-speed/law/SKILL.md`, then copy it to the root: `cp plugins/god-speed/law/SKILL.md SKILL.md`; `make check`
fails while the two differ. Work lands on `develop`; `main` holds only releases.

## License

[MIT](LICENSE). Built and maintained with [Professor](https://github.com/rezzminator/professor), the discipline layer for Claude Code.
