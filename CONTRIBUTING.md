# Contributing

Thanks for helping. This repository is the god-speed Claude Code plugin and the law it carries, [`SKILL.md`](SKILL.md): a Markdown file an agent reads each time god speed is on or the skill loads. Every line costs tokens on every invocation, so the bar for a change is that it alters what the agent *does*. A change to the plugin's code follows the README's [Development](README.md#development) section.

## Reporting a problem

Open an issue with the **Trigger or behaviour report** template. Include:

- the exact prompt;
- the agent and its version (`claude --version`, `codex --version`, `opencode --version`) and the model;
- whether god speed was on: with the plugin, the band above the prompt and `/god-speed status` say so; with the skill alone, a `Skill(god-speed)` line appears in Claude Code's transcript;
- what the agent did, and what you expected.

## Changing `SKILL.md`

1. Open an issue first for anything beyond a typo, so the behaviour change can be agreed before the wording.
2. Keep the `description` short: it is the trigger, and the agent routes on it alone.
3. State rules positively and once; no rule should appear twice.
4. Test the change on at least one agent. Run a prompt that ends with "God speed" and check that the skill loads and that the final report lists the decisions. Then run a prompt that only asks about the phrase and check that the skill does not load. Put both results in the pull request.
5. Edit `plugins/god-speed/law/SKILL.md`, bump the `version:` in its frontmatter (a patch for a wording fix, a minor for a behaviour change), then copy it over the root `SKILL.md`; `make check` fails while the two differ. The version badge in `README.md` is the plugin's version and stays.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
