// The three god-speed tools as the model reads them: their names, input limits and definitions, and every refusal and
// result line a call answers. Every model-facing word of the tools lives here, so a wording experiment swaps this file.
// It imports no other module of the plugin: the rest import from it.

import type { GodSpeedStatus } from '../contract';

export const OFF_TOOL = 'god_speed_off';
export const RULING_TOOL = 'god_speed_ruling';
export const ANSWER_TOOL = 'god_speed_answer';

/** Every way the model ends god speed, in the order its tool names them. */
export const STATUSES = ['resolved', 'blocked', 'lifted', 'not-an-order'] as const satisfies readonly GodSpeedStatus[];
/** A ruling's verdict as the user gave it; the rulings log reads the same two words. */
export const VERDICTS = ['kept', 'flipped'] as const;

export const REASON_MAX = 200;
/** The words of a legacy line's default name (`nameOf`); a ruling's own name is no longer refused for its word count. */
export const NAME_WORDS = 4;
/*
 * Each field has two lengths: the one the schema shows the model (`*_AIM`) and the one at which a call is refused
 * (`*_MAX`, twice it). A refused entry is sometimes never retried, so a slightly long field is logged rather than lost.
 */
export const NAME_AIM = 32;
export const NAME_MAX = 64;
/** What a ruling touches, in the order the tool names them; the log's `kind` is one of these. */
export const KINDS = ['scope', 'outward', 'loss', 'spend', 'unchecked', 'behaviour', 'foundation'] as const;
/** How far a ruling reverses: one step with nothing lost, hours of work or money, or not at all. */
export const REVERSALS = ['step', 'rework', 'never'] as const;
export const ASKED_AIM = 80;
export const ASKED_MAX = 160;
export const DID_AIM = 120;
export const DID_MAX = 240;
export const UNDO_AIM = 80;
export const UNDO_MAX = 160;
export const QUESTION_MAX = 300;
export const OUTCOME_MAX = 200;

export type ToolDefinition = {
  name: string;
  description: string;
  isDeferred: false;
  inputSchema: { type: 'object'; properties: Record<string, Record<string, unknown>>; required: string[]; additionalProperties: false };
};

/** The definitions the plugin registers, in order; each sits in every main chat's context, so each says only what a call needs. */
export const TOOLS: ToolDefinition[] = [
  {
    name: OFF_TOOL,
    description: 'Ends god speed, as the last call before your report. Example: {"status": "resolved", "reason": "export built, 214 tests pass"}. Answers that god speed is off; for resolved or blocked, with the rulings and pinned questions your report leads with.',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: [...STATUSES], description: 'resolved: done and verified; blocked: a blocker stops the rest; lifted: the user lifted it in words; not-an-order: the prompt only mentioned the phrase.' },
        reason: { type: 'string', maxLength: REASON_MAX, description: 'One line the user reads beside the status.' },
        noRulings: { type: 'boolean', description: 'true: you took no ruling in this run.' },
      },
      required: ['status', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: RULING_TOOL,
    description: 'Logs a decision you took for the user that changes what they get, god speed on or off. Kinds: scope (more, less or other than asked), outward (leaves this machine or others see it: merge, deploy, release, pull request, message), loss (deleted or overwritten for good), spend (money, paid runs or agents the ask did not need), unchecked (a check skipped, a claim unverified), behaviour (what the product\'s users see or feel), foundation (a contract, schema or design other work builds on). All else is craft, never logged: a name, format, flag, hidden default, file location, test setup, git mechanics. Test: shown the finished work, would the user ask "who told you to do that?" Plain words for a reader who saw none of the work: no ids, file or function names. Example: {"kind": "behaviour", "name": "All reminders earlier", "asked": "fix the late reminders", "did": "all 240 reminders now fire 1 hour earlier, not only the late ones", "undo": "shift only the late ones", "reversal": "step"}.',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...KINDS], description: 'What the decision touches.' },
        name: { type: 'string', maxLength: NAME_AIM, description: 'Its title, 2 to 4 words.' },
        asked: { type: 'string', maxLength: ASKED_AIM, description: 'What the user asked for or would assume, in their words.' },
        did: { type: 'string', maxLength: DID_AIM, description: 'What they get instead, outcome first with its count or name, then the reason in a clause.' },
        undo: { type: 'string', maxLength: UNDO_AIM, description: 'The words the user says to you to reverse it, as they would say them; when nothing reverses it, what is gone.' },
        reversal: { type: 'string', enum: [...REVERSALS], description: 'step: one step, nothing lost; rework: hours of work or money; never: cannot be reversed.' },
        question: { type: 'string', maxLength: QUESTION_MAX, description: 'Pins the ruling for the user\'s answer when the user reserved this call or a rework or never ruling was taken without their word. God speed off: only what can wait; ask a blocking point with AskUserQuestion. Example: "Build the import too?"' },
      },
      required: ['kind', 'name', 'asked', 'did', 'undo', 'reversal'],
      additionalProperties: false,
    },
  },
  {
    name: ANSWER_TOOL,
    description: 'Takes a pinned ruling off once the user answered it. Example: {"id": 3, "outcome": "user wants the route gone: deleted export.legacy", "verdict": "flipped"}. Answers how many stay pinned.',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'integer', minimum: 1, description: 'The pinned number: 3 for S3.' },
        outcome: { type: 'string', maxLength: OUTCOME_MAX, description: 'How the answer was applied, or why the thread closed.' },
        verdict: { type: 'string', enum: [...VERDICTS], description: 'Whether the user kept your ruling or flipped it.' },
      },
      required: ['id', 'outcome'],
      additionalProperties: false,
    },
  },
];

/** Every refusal and result line the tools answer, and the refusal of a question call under god speed. */
export const TOOL_TEXT = {
  over: (field: string, max: number): string => `${field} is over ${max} characters; shorten it.`,

  offSubAgent: 'Only the main chat may end god speed; report the reason to it instead.',
  offStatus: `${OFF_TOOL} needs a status: ${STATUSES.slice(0, -1).join(', ')} or ${STATUSES[STATUSES.length - 1]}.`,
  offReason: `${OFF_TOOL} needs a reason: the one line the user reads beside the status.`,
  offAlready: 'God speed is already off; nothing changed.',
  offLifted: 'God speed is off. Ask the user at forks again.',
  offNoRulings: `No ruling logged since god speed went on: log each ruling you took with ${RULING_TOOL}, a decision of one of its kinds, then end again; if you took none, end with noRulings true.`,
  /** The end with the work: the rulings and pinned questions the report leads with, one line each. */
  offReport: (lines: readonly string[]): string => (lines.length === 0
    ? 'God speed is off. Write the report now; from the next request on, ask the user at forks again.'
    : ['God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.', ...lines].join('\n')),
  /** One ruling of the run as the end lists it (its `rulingLine`), with the item it is still pinned as. */
  offRuling: (line: string, pinned?: { item: string; question: string }): string => `- ${line}${pinned === undefined ? '' : ` (pinned as ${pinned.item}: ${pinned.question})`}`,
  /** An item still pinned whose ruling is not among the run's, as the end lists it. */
  offPinned: (heading: string, text: string, ruling?: string): string => `- ${heading}: ${text}${ruling === undefined ? '' : ` (meanwhile: ${ruling})`}`,
  offUnread: 'The rulings log could not be read: lead the report with the rulings you logged in this run and the questions still pinned.',
  offFailed: 'god-speed: ending failed; god speed may still be on. Tell the user.',
  noAnswer: 'god-speed: no answer',

  rulingSubAgent: 'Only the main chat logs rulings; return the ruling to your parent instead.',
  rulingNoName: `${RULING_TOOL} needs name: the ruling's title, 2 to 4 words.`,
  rulingNoKind: `${RULING_TOOL} needs kind: ${KINDS.slice(0, -1).join(', ')} or ${KINDS[KINDS.length - 1]}. A decision that fits none is craft: do not log it.`,
  rulingNoAsked: `${RULING_TOOL} needs asked: what the user asked for or would assume, in their words.`,
  rulingNoDid: `${RULING_TOOL} needs did: what you did instead.`,
  rulingNoUndo: `${RULING_TOOL} needs undo: the words the user says to reverse it, or what is gone when nothing does.`,
  rulingNoReversal: `${RULING_TOOL} needs reversal: ${REVERSALS.slice(0, -1).join(', ')} or ${REVERSALS[REVERSALS.length - 1]}.`,
  rulingLogged: (id: string, count: string): string => `Logged ${id}; ${count}.`,
  rulingPinned: (id: string, item: string, count: string): string => `Logged ${id} and pinned it as ${item} for the user's answer; ${count}.`,
  rulingUnlogged: (item: string, count: string): string => `Pinned ${item}; ${count}. Its ruling could not be logged; name it in your report.`,
  rulingFailed: 'god-speed: logging the ruling failed; the log is unchanged. Put the ruling in your report.',

  answerSubAgent: 'Only the main chat keeps the sticky; return the question to your parent instead.',
  answerNoOutcome: `${ANSWER_TOOL} needs an outcome: how the user's answer was applied, or why the thread closed.`,
  answerBadId: (open: string): string => `id is an item's number, 3 for S3; ${open}.`,
  answerUnknown: (item: string, open: string): string => `${item} is not on the sticky; ${open}.`,
  answerBadVerdict: 'verdict is "kept" or "flipped".',
  answerVerdictOwed: (item: string): string => `${item} carried a ruling: say whether the user kept it or flipped it, verdict "kept" or "flipped".`,
  answerTook: (item: string, left: string): string => `Took ${item} off; ${left}.`,
  answerVerdict: (id: string, verdict: (typeof VERDICTS)[number]): string => `${id} ${verdict === 'kept' ? 'kept' : 'flipped by the user'}.`,
  /** What the model is told of the items the user answered by a press or an undo line: they are off, so it calls nothing for them. */
  pressed: (items: readonly string[], verdict: (typeof VERDICTS)[number]): string => `The user ${verdict === 'kept' ? 'kept' : 'reversed'} your ruling on ${items.join(', ')} themselves: logged and off the sticky, so call no ${ANSWER_TOOL} for ${items.length === 1 ? 'it' : 'them'}.`,
  answerCleared: (item: string): string => `${item} was cleared by the user with Reset, so there is nothing to take off: it was withdrawn without an answer and the choice you made meanwhile stands.`,
  /** What the next prompt tells the model of the user's Reset, by the ids that went. */
  reset: (rulings: readonly string[], items: readonly string[]): string => {
    const went = (ids: readonly string[], noun: string): string[] => (ids.length === 0 ? [] : [`${ids.length} ${noun}${ids.length === 1 ? '' : 's'} (${ids.join(', ')})`]);
    const stands = items.length === 0 ? '' : ' A cleared question was withdrawn without an answer, so the choice you made meanwhile stands.';
    return `The user pressed Reset and cleared the board: ${[...went(rulings, 'ruling'), ...went(items, 'pinned question')].join(' and ')} went. Do not log them again or list them in your report.${stands} Log only new decisions from here.`;
  },
  answerUnlogged: ' The verdict could not be logged; name it in your report.',
  answerFailed: 'god-speed: taking the item off failed; the sticky is unchanged.',
  stickyEmpty: 'the sticky is empty',
  stickyOpen: (items: readonly string[]): string => `open: ${items.join(', ')}`,

  /** The line the first tool result of a run with no ruling carries. */
  remind: `god-speed: a decision of ${RULING_TOOL}'s kinds is logged when you settle it, before the call that carries it out.`,

  ask: `God speed is on: decide this yourself. A ruling, one of ${RULING_TOOL}'s kinds, is logged there, the question in its question field when the user reserved the call or the ruling is rework or never; craft is decided silently.`,
} as const;
