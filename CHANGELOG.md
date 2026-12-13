# Changelog

Every release of god-speed. Versions follow [semantic versioning](https://semver.org); each release is the `main` commit tagged `god-speed--v<version>`, with a GitHub release carrying the section below.

## [Unreleased]

- feat: the model ends god speed itself, with its work: `god_speed_off` takes a `status` (`resolved`, `blocked`, `lifted`, `not-an-order`) beside its `reason`, and the band keeps that outcome, in the shape of the row it shows while on, until your next prompt; `/god-speed status`, the toast, the state file and the log carry the status.
- feat: the band's title closes on a fade mirroring the one that opens it.
- feat: the sticky, a `Sticky` pane at the chat's right where, under god speed, the model pins each question it would have asked and each open thread only you can close, with its ruling meanwhile, and takes it off once you answer; the band counts the items and the law tells the model to pin instead of asking.
- feat: the rulings log: under god speed the model logs every fork it settles alone with the new `god_speed_ruling_add` tool (`text`, `flip`), a sticky item's ruling is logged with it, and `god_speed_sticky_remove` takes a `verdict` (`kept` or `flipped`) recorded against that ruling; the log is an append-only `rulings.{session}.jsonl` beside the state file that outlasts compaction and `/clear`, the `Sticky` pane shows it in a `Rulings` section under `Needs you`, the band adds `M rulings (K live)`, and the law (0.7.0) tells the model to log each ruling.
