# Changelog

Every release of god-speed. Versions follow [semantic versioning](https://semver.org); each release is the `main` commit tagged `god-speed--v<version>`, with a GitHub release carrying the section below.

## [Unreleased]

- change: `god_speed_ruling` takes `kind` (`scope`, `outward`, `loss`, `spend`, `unchecked`, `behaviour`, `foundation`), `name`, `asked`, `did`, `undo` and `reversal` (`step`, `rework`, `never`) in place of `text`, plus the optional `question`; only a decision that changes what the user gets is logged, and the description gives the test. Migrate: a caller of the old `text` sets `did` and the new fields; a log line written with `text` still reads, as a dim `NOTE` that reverses in `step`. The tool definitions together stay under 3,700 characters.
- feat: the `Sticky` pane draws each ruling as a card by weight: a tally of chips per kind, `Needs you` and `Decided` ordered `never`, `rework`, `step`, the `asked` against `did` rows aligned, answered rulings folded to one line, and `step` rulings one line each when rows run short.
- change: the law (0.11.0) logs only decisions that pass the test the tool names, decides silently a fork whose every option delivers what was asked, and pins a question only when the user reserved it or a `never` or `rework` ruling was taken without their word; the texts after a compaction and the end list read `R4 scope · name: did (undo: undo)`, `never` first.
- fix: the model's ruling tools are offered to the main chat from its first request, god speed on or off; before, they were offered only while god speed was on, which a loop's first request never sees, so no model could call them. A call god speed does not allow is refused with one line; sub-agents still get none.
- change: `god_speed_ruling_add` and `god_speed_sticky_add` are one tool, `god_speed_ruling` (`name`, `text`, optional `question` that pins the ruling for your answer), and `god_speed_sticky_remove` is `god_speed_answer`; no model could call the old names, so nothing migrates. The tool definitions are leaner, under 2,200 characters together.
- feat: `god_speed_off` ending `resolved` or `blocked` answers with every ruling logged since god speed went on and every question still pinned, which the report leads with, and refuses an end with no ruling logged unless the call says `noRulings: true`.
- feat: a main-chat `AskUserQuestion` call under god speed is refused, telling the model to decide the fork and log it with the question attached.
- fix: a prompt that only talks about the phrase no longer turns god speed on: the phrase counts opening or closing the prompt's first or last line, and the `phrases` option follows the same rule.
- feat: the law (0.10.0) has the model log each fork as it settles it, pin a question or an open thread through its ruling, and lead the report with what `god_speed_off` lists.
- fix: the phrase typed while a turn runs turns god speed on as soon as the turn takes it in — at the next tool result or the turn's end — where before it waited for the next turn to start, so a long turn ran on with god speed off.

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
