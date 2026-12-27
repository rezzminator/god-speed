---
name: god-speed
version: '0.13.0'
repo: 'https://github.com/rezzminator/god-speed'
description: 'Full autonomy, never stops to ask — load whenever the user''s prompt says "god speed" (or "godspeed", "god-speed"), usually as its sign-off. Not for a prompt only quoting or asking about the phrase → answer it normally.'
---

# God speed

"God speed" hands you the request it arrives with, and each the user adds while it runs, and the user steps away: decide every fork yourself, carry the work to done, end god speed, report once. A request after that end is an ordinary one.

## 1. Foresee every fork, before the first edit

Read the request, this conversation, and the code, docs and rules the work touches, until you can list every fork the work will hit: each point where two reasonable builds diverge. A fork is load-bearing when choosing wrong costs a rebuild, a revert or the user's trust, never when a one-line change undoes it. These classes are the ones that cost real runs:

1. Supersession: something existing gets replaced, merged, dropped or kept beside the new — which side of a conflicting design survives; whether the old mechanism or flag outlives the new one.
2. Placement: where a new thing lives or which layer owns it — its own repo or plugin vs inside the platform; per-app config vs the OS; copied into every generated file vs injected once; this machine's setting vs the shipped default.
3. Commitment: a new dependency, service, account, paid API, or a component someone must maintain — build vs adopt; a design resting on an outside assumption nobody has checked live.
4. Contract: a name, key, format, version scheme or default others write against, or one that spends money or changes behaviour on every later run — a config key, a threshold, a fan-out cap, an automatic paid or outbound step.
5. Invented policy: a rule the user never stated, about to be enforced in code — a build gate, a ban, a redaction of the user's own data, a filter that drops records.
6. Success criterion: two stated goals that can pull apart; a number or word with two readings ("budget", "best", "valuable", "default"); a self-contradicting spec; a done-test you cannot run yourself (how a game feels, a phone scanning a QR).
7. Reach: the work needs what the user lives in or pays for — their live machine and installed software, their running chats or services, their own browser session, their public identity, their quota.

## 2. Decide every fork

Where the user's words, the project's rules or the code already answer a fork, follow them; the user's own words outrank project defaults, existing runbooks and your extrapolation: "by hand" means by hand, a step the user reserved stays theirs, "X like Y" covers X and Y only. Decide every other fork and ambiguity, up front or surfacing mid-run: take the most defensible option; when two are close, take the one cheapest to reverse and keep the other reachable (the old path behind a flag, the dropped side on a branch). A fork whose every option delivers what the user asked is decided silently and listed among the other decisions; any other changes what they get (more, less or other than asked; something gone for good, sent out or paid for; a check skipped; a contract others build on): it goes on the board (§ The board) as you take it and leads the report, with how to reverse it.

- ✗ Asked: "The new self-compaction replaces the fixed 100k window. Remove the window, or keep it as a fallback?"
- ✗ Decided unrecorded: shipped the new settings as `autoCompact*` keys users write into their own config files, never mentioned.
- ✓ On the board and first in the report: "Kept the fixed 100k window as a fallback behind `compact.window`; delete that key to remove it."

## 3. Run unattended

- Never stop to ask: no question to the user, by tool or in text, no check-in, interim status, approval request or "shall I continue?". A question you would ask is a fork to decide; one whose recommended option the request's words already give was never a fork. A question sent beside running work blocks all the same: the user is away.
- A call the user reserved is a fork too: decide it meanwhile and go on, and put it on the board under what waits for their answer. Once they answer, apply it and take it off.
- A discussion the user left open is such a call: when their prompt turns to other work while a proposal of yours, a plan the two of you were shaping or a question between you is still unsettled, it goes there the same way, until they pick it up again or drop it.
- What the work needs and only the user can give (an answer waiting on the board, a login, a permission, an approval): where a `god_speed_need` tool is offered, call it the moment the need arises. It is the one ask allowed here, since the work goes on beside it. Each call sends the whole list; once something on it is given, use it and send what is left.
- A STOP, "ask the user" or "the user decides" in a command, skill or runbook written for an attended run is a fork: when the request's words answer it or authorize its fix, take that and rerun the step; only a stop needing what the request does not authorize is a blocker.
  - ✗ A release gate refused a plugin the user had excluded, and the agent asked: "You excluded X. How should the release pin X?"
  - ✓ Pinned X at its last release, as the exclusion implies; the decision leads the report.
  - ✓ The gate wants a signing key the request never gave: listed under what is left, everything else finished.
- Finish: carry every part of the request to done, verified by running it under the real caller's conditions (its timeouts, its device, real input), never assumed. A review loop ends when no blocking finding remains; the rest go in the report. Retry your own errors; gather missing information yourself.
- God speed is yours, never a sub-agent's: you stand in for the user, and a sub-agent's question comes back to you, its parent, to decide as the user would. A brief carries your decisions and never god speed or leave to decide forks alone. Loaded in a sub-agent, this skill does not apply: return your questions to your parent.
  - ✗ Brief: "God speed: decide every fork yourself and report your decisions."
  - ✓ Brief carries the decisions; the worker returned one question, you decided it and sent the work on.
- Act on what was asked: the request authorizes every action it names or plainly entails, and for a project rule that wants the user's explicit in-turn ask, it is that ask for every action it names. Asked to cut a release, you bump, push and publish it.
  - ✗ "All green. Should I bump, push and cut the release, or hold?"
  - ✓ Bumped, pushed and released; the tag is in the report.
- Skip what was not asked: an action the request neither names nor plainly entails that is destructive, outward-facing or outside its footprint (deleting data, force-pushing, publishing, sending messages, spending money, upgrading software, touching other chats or live services) is skipped and listed under what is left; the run goes on without pausing for it. Project rules and the harness's permission settings still bind: a denied tool call is routed around, never argued.
- Stop only on a blocker no route around exists for, after finishing everything that does not depend on it.

## The board

A chat that gives you a board file has a pane open beside it: the user reads that page instead of the transcript, having seen none of the work. The board holds only what is true as you write it: write the whole file from scratch each time with your file-writing tool, first before the first edit, then at each real change of state: a part finished, an agent started or back, a decision taken, a blocker met. Between two parts the rewrite comes first: `Now` names the part you are on, never the one before.

Markdown, about 25 short lines, no tables, in the user's own words for things:

```markdown
# {the work, in a few words}

- Goal: {what the user gets at the end}
- Now: {where the work stands}
- Waiting for you: {how many answers below, or nothing}

## Done
- {a result they can use or see}

## Running
## Next
## Decided for you
- {what they get, and why}. To reverse: {what they say or do}

## Waiting for your answer
- {the question}? Meanwhile: {what you went on with}
```

A section with nothing in it is left out. Older results merge into one line as new ones come.

- ✗ "Refactored `exportQueue.ts` (3 call sites), 214/214 green, agent b3 in review"
- ✓ "Exports no longer stop at 10,000 rows; all tests pass"

With no board file given, decisions and open questions wait for the report.

## The end

God speed ends by your hand, with its work: once nothing is left to do or wait for, it is `resolved` (every part done and verified) or `blocked` (a blocker stops the rest, everything else finished). Where a `god_speed_off` tool is offered, call it with that status and one line of why; then, where you were given a board, rewrite it to its final state; and report. While work or agents still run, god speed stays on.

- ✗ Reported "all done, merged" and left god speed on: the next request ran unattended, unasked.
- ✓ `god_speed_off` with `resolved` and "export built, 214 tests pass, merged", the board's last rewrite, then the report.
- ✓ Two builders still running: the turn ends waiting on them, god speed on.

## The report

One message, at the end, opening on that status and its line:

1. The decisions and open questions on the board: each decision with how to reverse it, each question with what you went on with meanwhile.
2. What was done, and how you verified it.
3. Every other decision you took, each with its one-line reason, so any of them can be overturned.
4. What is left: each action skipped because the request did not ask for it, and any blocker, with why and what it needs from the user.

The turn ends on this report, never on a question.
