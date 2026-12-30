# Changelog

Every release of god-speed. Versions follow [semantic versioning](https://semver.org); each release is the `main` commit tagged `god-speed--v<version>`, with a GitHub release carrying the section below.

## [Unreleased]

### Fixed

- A chat stopped in the middle of a turn, as by a forced reload or a crash, and then resumed keeps god speed as it last stood. Claude Code saves a plugin's state only when a turn ends, so a switch made in that turn was lost. god speed now takes it from its own state file at the start, where that is newer; with `stateFile` empty the switch is still lost.

## [2.0.0] — 2026-12-29

### Added

- `god_speed_need`: the model lists what only you can give (an answer, a login, a permission, an approval) and goes on working. The pane at the chat's right shows each in full, first, over the board, until the model clears it, through god speed's end, a compaction and a resume. A new one opens the pane, with or without a board and even after you closed it. Above the prompt one short mention, whatever `band` says, tells how many there are and where, or names `/god-speed board` while the pane is closed or the terminal is too narrow for it. Each new need shows a toast and sends a native notification through your `preferredNotifChannel`. Your next prompt tells the model which are open, and the end of god speed names them.
- The first session turns on Claude Code's auto-update for the marketplace the plugin was installed from, once; a setting you made stays. Turn it off in `/plugin` → Marketplaces.
- On a Claude Code older than 2.1.328 the chat's start says so in one line and names the fix, `claude update`.
- The README has a section for agents, and `llms.txt` points at it: the command, the minimum version, what the plugin runs, writes and sends, how to check it and how to remove it.

### Changed

- The board reminder comes at three results or a minute after the board's last change or the last reminder, half as often each time the board stays unchanged, up to 24 results and ten minutes. A failed `Write` or `Edit` of the board says on its own result to read the file and write it again.
- **Breaking:** the decision log is gone, and the pane at the chat's right is now a board: one Markdown page the model rewrites with its ordinary file tools as the work moves, saying the goal, where the work stands, what is done, running and next, and the decisions taken for you with how to reverse them. The pane opens at the first content, shows each rewrite at once whoever makes it, and stays after god speed ends and after a resume.
  - Removed: the tools `god_speed_ruling` and `god_speed_answer`; the `noRulings` option of `god_speed_off`; `/god-speed decisions`; the presses `keep`, `keep all`, `undo`, `answer` and `Reset`; the tools' rows in the transcript; the counts of waiting questions and decisions in the band.
  - Migrate: answer or reverse a decision by saying so in chat; open the pane with `/god-speed board`; drop the two tool names and `noRulings` from any prompt, permission rule or hook that names them. `god_speed_off` ends a run without a logged decision. A script that read `rulings.{session}.jsonl` reads `board.{session}.md` in the same folder instead, which is prose with no fixed fields. Your old `rulings.*.jsonl` files are neither read nor deleted.
- The main chat reads and writes its own board, ends god speed and lists what it needs from you without a permission prompt, so an unattended run no longer stops there in Claude Code's default permission mode. Every other path and tool asks as before.
- The law, 0.14.0, tells the model to keep the board, which holds the decisions taken for you and no questions, and to lead its report with those decisions and every open question.
- One command installs the plugin: `claude plugin install god-speed --marketplace rezzminator/professor`. This repository's own marketplace is now named `god-speed` (was `professor`), so it no longer blocks the `professor` one, or the other way round. An install made from this repository's address keeps updating. A machine that added this repository as `professor` earlier is still refused when it adds the family: `claude plugin marketplace remove professor` clears it, removing those plugins and their saved options, then install again.

### Fixed

- A prompt typed over a running turn that was still waiting when the session ended, as at `/clear`, no longer turns god speed on or off in the next one.
- A session that leaves while its start is still running no longer fails to offer the tools with `no session is bound`: they are offered at the next prompt.
- A log writer no longer waits on a lock it already holds, which could hold every other log writer for up to 10 s.

## [1.3.0] — 2026-12-24

### Added

- feat: `Reset` on the `Sticky` pane, pressed twice, clears every ruling and pinned question of the chat; god speed keeps its state, the numbers go on, and your next prompt tells the model once.
- feat: `god_speed_ruling` works with god speed off too: a decision is logged and a question pinned as while on, and logging never turns god speed on. Off, the band's row also shows the decisions left to review while the pane is closed, and after a compaction the model is told what still stands even in a chat that never turned god speed on.

### Fixed

- fix: the `Sticky` pane draws its folded decisions with their preview line again instead of showing none: no button holds a layout box, and a part that cannot be drawn is left out and logged instead of blanking the pane.

### Changed

- Development: the tests carry no time limit and judge no elapsed time, so a slow machine no longer fails them; `vitest` 5.1.2, TypeScript 7.1.2, and Node 22.12 or newer to run them.

## [1.2.0] — 2026-12-22

- change: `god_speed_ruling` takes `kind` (`scope`, `outward`, `loss`, `spend`, `unchecked`, `behaviour`, `foundation`), `name`, `asked`, `did`, `undo` and `reversal` (`step`, `rework`, `never`) in place of `text`, plus the optional `question`; only a decision that changes what the user gets is logged, and the description gives the test. Migrate: a caller of the old `text` sets `did` and the new fields; a log line written with `text` still reads, as a dim `note` that reverses in `step`. The tool definitions together stay under 3,700 characters.
- feat: the `Sticky` pane reads as a titled index. Its head says what is left for you (`1 needs you · 5 to review`); each pinned question is an open card, each standing decision one titled row with what you got beneath it, hardest to undo first, a rule between rows; a press opens a row to what you asked, what you got and how to undo it, and answered decisions fold behind `▸ 3 settled`. No question or outcome is cut.
- feat: answer a decision by a press: `keep` logs it, `keep all` logs every decision left to review, `undo` puts the undo words in your prompt and `answer` starts your answer there; an undo counts once you send it. The model is told of what you kept or undid.
- feat: an opened decision carries `dismiss`, which folds it back to its one-line title and settles nothing; a second press on the title still does the same.
- feat: the three tools' calls draw in the transcript as readable rows in place of raw arguments: a decision by its title, the end of god speed as a receipt of every decision of the run with the same answers on it. The full view (ctrl+o) keeps every character.
- feat: `/god-speed decisions`, or a press on the band's count, opens the pane. While god speed is off and a question waits with the pane closed, one band row says so.
- change: the band counts `2 need you` and `3 to review` in place of `2 on the sticky` and `5 rulings (3 live)`.
- feat: the plugin log records everything that happens: each decision, refusal, answer, press, command, held prompt, line told to the model, compaction, and pane opened or closed, beside the switch; the doctor names a fix for every error and warning.
- change: the law (0.11.0) logs only decisions that pass the test the tool names, decides silently a fork whose every option delivers what was asked, and pins a question only when the user reserved it or a `never` or `rework` ruling was taken without their word; the texts after a compaction and the end list read `R4 scope · name: did (undo: undo)`, `never` first.
- fix: the model's ruling tools are offered to the main chat from its first request, god speed on or off; before, they were offered only while god speed was on, which a loop's first request never sees, so no model could call them. A call god speed does not allow is refused with one line; sub-agents still get none.
- change: `god_speed_ruling_add` and `god_speed_sticky_add` are one tool, `god_speed_ruling` (`name`, `text`, optional `question` that pins the ruling for your answer), and `god_speed_sticky_remove` is `god_speed_answer`; no model could call the old names, so nothing migrates. The tool definitions are leaner, under 2,200 characters together.
- feat: `god_speed_off` ending `resolved` or `blocked` answers with every ruling logged since god speed went on and every question still pinned, which the report leads with, and refuses an end with no ruling logged unless the call says `noRulings: true`.
- feat: a main-chat `AskUserQuestion` call under god speed is refused, telling the model to decide the fork and log it with the question attached.
- fix: a prompt that only talks about the phrase no longer turns god speed on: the phrase counts opening or closing the prompt's first or last line, and the `phrases` option follows the same rule.
- feat: the law (0.10.0) has the model log each fork as it settles it, pin a question or an open thread through its ruling, and lead the report with what `god_speed_off` lists.
- fix: the phrase typed while a turn runs turns god speed on as soon as the turn takes it in — at the next tool result or the turn's end — where before it waited for the next turn to start, so a long turn ran on with god speed off.
- change: the decision log is written before the work: the model is reminded once per god speed run, at its first tool result, to log a decision before acting on it; a field longer than the tool shows is logged up to twice that length instead of refused, and a name is no longer refused for its word count.
- fix: the `Sticky` pane redraws when a decision is logged and reads the decision log when it draws, so it no longer shows an empty card or an empty pane after a reload.

## [1.1.1] — 2026-12-19

- fix: a prompt typed over a running turn and then pulled back no longer turns god speed on or adds a request; its effect waits until the transcript shows it delivered.

## [1.1.0] — 2026-12-15

- feat: a ruling carries a short name of four words at most (`god_speed_ruling_add` takes `name` and `text`), and the `Rulings` section lists each by number and name with its sentence beneath, no time; a log line written before this is listed by its first four words.
- feat: the law (0.9.0) has the model pin a discussion you left open for other work to the sticky as a thread.
- change: `god_speed_ruling_add` no longer takes `flip`, and the log's lines and the pane no longer carry it; an older line's `flip` is ignored.

## [1.0.0] — 2026-12-13

- feat: the model ends god speed itself, with its work: `god_speed_off` takes a `status` (`resolved`, `blocked`, `lifted`, `not-an-order`) beside its `reason`, and the band keeps that outcome, in the shape of the row it shows while on, until your next prompt; `/god-speed status`, the toast, the state file and the log carry the status.
- feat: the band's title closes on a fade mirroring the one that opens it.
- feat: the sticky, a `Sticky` pane at the chat's right where, under god speed, the model pins each question it would have asked and each open thread only you can close, with its ruling meanwhile, and takes it off once you answer; the band counts the items and the law tells the model to pin instead of asking.
- feat: the rulings log: under god speed the model logs every fork it settles alone with the new `god_speed_ruling_add` tool (`text`, `flip`), a sticky item's ruling is logged with it, and `god_speed_sticky_remove` takes a `verdict` (`kept` or `flipped`) recorded against that ruling; the log is an append-only `rulings.{session}.jsonl` beside the state file that outlasts compaction and `/clear`, the `Sticky` pane shows it in a `Rulings` section under `Needs you`, the band adds `M rulings (K live)`, and the law (0.7.0) tells the model to log each ruling.
- feat: god-speed is a Claude Code plugin, a per-chat switch only you turn on, by your own typed phrase, `/god-speed`, or a press on the band above the prompt; the band shows its state at all times, the model's one way out is `god_speed_off`, and a Skill call naming god-speed is refused while off. The law stays one file, `plugins/god-speed/law/SKILL.md`, the root `SKILL.md` its byte-equal copy for skill-only installs.
- feat: the band gets room and a speed trail: a blank row above, a green fade into the title, toned facts and the off row indented.
- feat: the band's colour is an option: gold by default, a theme colour name or a hex.
- feat: the model hears about god speed only when it changes; the law enters a chat once.
- fix: god speed's law comes back after every compaction, and the band hides while off.
- fix: the outcome row's pill starts in the column the row holds while on.
