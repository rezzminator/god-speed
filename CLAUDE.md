# god-speed

A Claude Code function-hooks plugin: a per-chat god speed switch, under
which the model decides every fork and never stops to ask. Only the user
turns it on: their own typed prompt holding the phrase, `/god-speed on` or
bare `/god-speed` while off, a press on the band above the prompt. The
model's tools never turn it on: `god_speed_off` ends it; `god_speed_ruling`
logs only a decision that changes what the user gets, one of the seven kinds
in `plugins/god-speed/src/tools.ts` (a decision fitting none is craft, and
refused), with what the user asked, what the model did, the step that undoes
it and a reversal weight `{step|rework|never}`, to the rulings log; its
`question` pins the ruling when the user reserved that call or a `rework` or
`never` ruling was taken without their word. Logging and pinning work with
god speed on or off and never change the switch. The sticky pane at the chat's
right draws the log as a titled index: pinned questions as open cards, each
standing decision a row a press opens to its card, answered ones folded. The
user answers in words, which `god_speed_answer` records as a kept/flipped
verdict on a pinned item, or by a press only they can make: `keep` logs the
decision kept, `undo` and `answer` only fill the prompt, and an undo counts
once they send it. A main-chat `AskUserQuestion` under god speed is refused.
By default the band shows while god speed is on; while off, it shows only the
model's outcome, or a question or decision waiting with the pane closed
(option `band` in
`plugins/god-speed/.claude-plugin/plugin.json`). The same law ships as the standalone
skill `SKILL.md` for Claude Code, Codex and OpenCode.
`README.md` is the behavioural spec.

## Layout

- `plugins/god-speed/`: everything that installs, and nothing else — the directory scans only this folder, so dev files never go in it; `tests/` there is the exception `claude plugin test` requires.
- `plugins/god-speed/law/SKILL.md`: the law's one source; the hooks read its body from the plugin root. The repo-root `SKILL.md` is its byte-equal copy for skill-only installs; the plugin has no `skills/` directory.
- `plugins/god-speed/hooks/god-speed.tsx`: the one hooks module `hooks.json` loads, a thin adapter over `plugins/god-speed/src/`.
- `plugins/god-speed/src/`: every decision, pure and unit-tested, one file per concern; `tools.ts` holds the three tools' definitions and every line they answer the model, `card.ts` a decision's closed row and open card, shared by pane and transcript, `pane.ts` the sticky pane's layout, `tool-row.ts` the tools' transcript rows, god speed's end a receipt of the run's decisions, the expanded view and the result the model reads left whole; root `tests/` holds one vitest file per concern.
- `plugins/god-speed/contract.d.ts`: the switch and the sticky the host keeps with the transcript, declared for `$.state`; `plugin.json` names it in `types`, `plugins/god-speed/src/switch.ts` takes its types from it, and it imports nothing.
- `plugins/god-speed/tests/`: the function-hook tests on the `claude plugin test` kit; `lines.ts`, shared with root `tests/`, reads a drawn tree as lines.
- `plugins/god-speed/libexec/doctor`: reads the plugin log and prints one line per check.
- `types/claude-code.d.ts`: the plugin API, written by Claude Code, the truth for every hook's shape; grep it before using an event.
- `plugins/god-speed/.claude-plugin/`: `plugin.json` (manifest, `userConfig`) and `icon.svg`; the plugin installs as `god-speed@professor`, from Professor's marketplace or this repo's own `.claude-plugin/marketplace.json`.
- `scripts/check-structure.mjs`: the leak scan, the standalone scan and the law-copy check; `scripts/release-check.sh` the version places.

## Commands

- `make check` from the repo root passes before a commit: `npm ci`, `npm test` (vitest, then `claude plugin test`), `npm run typecheck`, `npm run validate:plugin`, `npm run check:structure`, under mise `node@22` with `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`. A machine without `claude` on `PATH` prints `NOT RUN: missing claude`, never a pass.
- One concern: `mise exec node@22 -- npx vitest run tests/{concern}.test.ts`.
- `make release-check` runs every check `ci.yml` runs on a `develop → main` pull request, the same make targets (`check`, `release`); run it after `git fetch origin main`.
- A live check loads the checkout with `claude --plugin-dir plugins/god-speed` and `CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`, with any installed copy disabled for that run; `/god-speed status` prints the state, `/god-speed decisions` opens the pane.
- Logs go to `$PLUGIN_LOG_DIR/god-speed`, else `~/.local/state/god-speed/logs`; `plugins/god-speed/libexec/doctor [--since {ISO time}]` reads them.

## Rules

- Every on/off transition is a function in `plugins/god-speed/src/switch.ts`, and only the user's three doors call `switchOn`: the typed prompt (`promptContext`), `/god-speed` (`commandRun`), the band press.
- A prompt counts as the user's only when its `origin.kind` is `composer` or `bridge` and it is not `isMeta`; `/god-speed` turns god speed on only from such an origin.
- The tools are offered to the main chat from its first request whatever the switch, and `tool.offer` hides them only from sub-agents: a loop's offer is fixed before its first request, so a bad call is refused in its handler.
- The switch and the sticky are each written only by a literal `$.state.set({ plugin: 'god-speed', key: '{switch|sticky}' }, …, { …, lasts: 'transcript' })` in the hooks module: the host keeps no value written any other way.
- The law reaches the model as context on a main-chat prompt or a main-chat tool result, never through the system prompt (it would rewrite the prompt cache) and never to a sub-agent; a Skill call naming god-speed is refused.
- A `/god-speed` name another owner holds never fails the start: `command.run` answers it, `command.describe` gives its menu line, and `prompt.attachment` always removes the `god-speed` entry from the model's skill listing for the main chat and every sub-agent.
- No option, variable or file starts a chat with god speed on: a new session and `/clear` start `OFF`, a stored value that does not parse reads `OFF`, and the state file is written, never read back; `rulings.{session}.jsonl` beside it, the one file the plugin writes and reads back, holds no switch state.
- The plugin sends nothing anywhere: no install count, no auto-update, no telemetry.
- Standalone, per Professor's `plugins/CLAUDE.md` § Standalone: no Professor path, agent or wording in the plugin's code or a file it writes; credit only in the README and manifest. `npm run check:structure` fails `professor` or `pfm` in `plugins/god-speed/{hooks,src}/`.
- A law edit goes to `plugins/god-speed/law/SKILL.md`, bumps its frontmatter `version:` (the skill's own, apart from the plugin's), then `cp plugins/god-speed/law/SKILL.md SKILL.md`; `make check` fails while the two differ.
- A new behaviour lands in `plugins/god-speed/src/` as a pure function with a test watched failing first; the adapter only wires it.
- Every event of the switch, the sticky, the rulings, the pane and a press is a plugin-log row, refusals and swallowed errors included; an error or warning event adds a line with its fix to `PLUGIN_EVENTS` in `plugins/god-speed/libexec/doctor`.
- Every option is also a variable `GOD_SPEED_{OPTION}`: variable > option (`pluginConfigs`, `/config`) > default; unset or blank is absent; a bad value is named and the default applies. A new option adds its `ENV` entry (`plugins/god-speed/src/options.ts`), its literal `$.env.get` in `loadOptions`, its `userConfig` key, its README row and its case in `tests/options.test.ts`.
- `$` is passed only to functions declared at the top level of the hooks file and always spelled `$.noun.event(...)`, and `$.env` names are string literals: Claude Code checks this statically and otherwise loads the module with zero hooks. `npm run validate:plugin` catches it.
- A version bump moves `plugins/god-speed/.claude-plugin/plugin.json`, `package.json`, `package-lock.json`, `plugins/god-speed/src/version.ts` and the README badge together; `scripts/release-check.sh` and `tests/version.test.ts` prove it.
- The Claude Code version the README says the plugin is tested on is `CLAUDE_CODE_VERSION` in `.github/workflows/ci.yml`, kept equal in `.github/workflows/check.yml`; `scripts/release-check.sh` fails a README that differs.
- Public repo: no machine-absolute paths, personal data or private project names in a tracked file; `npm run check:structure` scans for them.

## Branches and releases

- Every change lands on `develop`, by a commit or a pull request, and no CI runs on a push. `.github/workflows/ci.yml` runs on the `develop → main` pull request only, `.github/workflows/publish.yml` on its merge; `gh workflow run check.yml --ref {branch}` runs the `check` job on demand and gates nothing. Never force-push or delete `develop`.
- `main` holds only releases. It moves only by merging the `develop → main` pull request, with a merge commit and never a squash, so both branches share one history, and only after its `ci` check passes: never a direct push. Professor's marketplace installs the plugin from `main` (`git-subdir`, `ref: main`), so users only ever get a released version.
- A change's notes go under `## [Unreleased]` in `CHANGELOG.md` until a release renames that heading (step 1 below).
- A release, in order:
  1. On `develop`: bump the version in every place the version-bump rule under § Rules names, and move `## [Unreleased]` in `CHANGELOG.md` to `## [X.Y.Z] — date`. Every merge into `main` publishes, so a pre-release suffix (`-dev.N`, `-alpha`) becomes the real release version here.
  2. `make release-check` passes, after `git fetch origin main`.
  3. Open the `develop → main` pull request. Its `ci.yml` runs the same make targets, `check` on Linux and macOS and `release`, and its `ci` job passes only when every one succeeded; `release` requires the version to have moved past `main`'s and the CHANGELOG section to yield notes.
  4. Merge once `ci` is green. The merge is the release: `publish.yml`'s `publish` job tags the merge commit `god-speed--vX.Y.Z` and publishes the GitHub release from the CHANGELOG section. No tag is pushed by hand.
- Semantic versioning: a fix is a patch; a new option or behaviour is a minor; a renamed or removed option or argument is a major, and its CHANGELOG entry says how to migrate.
- Publishing: code is pushed, and a release is cut, only when the owner asks.
- Git writes go through this repo's gitter, `.claude/agents/gitter.md`.
