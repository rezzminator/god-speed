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
export const NAME_WORDS = 4;
export const NAME_MAX = 40;
/** What a ruling touches, in the order the tool names them; the log's `kind` is one of these. */
export const KINDS = ['scope', 'outward', 'loss', 'spend', 'unchecked', 'behaviour', 'foundation'] as const;
/** How far a ruling reverses: one step with nothing lost, hours of work or money, or not at all. */
export const REVERSALS = ['step', 'rework', 'never'] as const;
export const ASKED_MAX = 120;
export const DID_MAX = 160;
export const UNDO_MAX = 120;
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
    description: 'Logs a decision you took for the user that changes what they get, in the pane they read. Log it the moment you take it, before your next tool call. Only these kinds are rulings: scope (built more, less or other than asked), outward (left this machine or others see it: merge, deploy, release, pull request, post, message), loss (deleted or overwrote what cannot come back as it was), spend (money, paid runs or agents beyond what the ask needed), unchecked (a check skipped or a claim shipped unverified), behaviour (what the product\'s users see or feel), foundation (a contract, schema or design other work builds on). All else is craft, never logged: a name, format, flag, hidden default, file location, test setup, git mechanics. Test: shown the finished work, would the user ask "who told you to do that?" No: craft. Write each field in plain words for a reader who saw none of the work: no ids, no code names the user never used. Example: {"kind": "scope", "name": "No import", "asked": "export orders to CSV", "did": "built the export only; left out the import you did not ask for", "undo": "say add import", "reversal": "step"}. Answers its number, e.g. "Logged R4; 4 rulings (4 live)."',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...KINDS], description: 'What the decision touches.' },
        name: { type: 'string', maxLength: NAME_MAX, description: `Its short name, ${NAME_WORDS} words at most.` },
        asked: { type: 'string', maxLength: ASKED_MAX, description: 'What the user asked for or would assume, in their words.' },
        did: { type: 'string', maxLength: DID_MAX, description: 'What you did instead.' },
        undo: { type: 'string', maxLength: UNDO_MAX, description: 'The one step that reverses it, or what is gone when nothing does.' },
        reversal: { type: 'string', enum: [...REVERSALS], description: 'step: one step, nothing lost; rework: hours of work or money; never: cannot be reversed.' },
        question: { type: 'string', maxLength: QUESTION_MAX, description: 'Pins the ruling for the user\'s answer when the user reserved this call or a rework or never ruling was taken without their word. Example: "Build the import too?"' },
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
  over: (field: string, max: number, unit: 'words' | 'characters'): string => `${field} is over ${max} ${unit}; shorten it.`,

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
  rulingOff: 'God speed is off: put the decision in your reply, or ask the user.',
  rulingNoName: `${RULING_TOOL} needs name: the ruling's short name, ${NAME_WORDS} words at most.`,
  rulingNoKind: `${RULING_TOOL} needs kind: ${KINDS.slice(0, -1).join(', ')} or ${KINDS[KINDS.length - 1]}. A decision that fits none is craft: do not log it.`,
  rulingNoAsked: `${RULING_TOOL} needs asked: what the user asked for or would assume, in their words.`,
  rulingNoDid: `${RULING_TOOL} needs did: what you did instead.`,
  rulingNoUndo: `${RULING_TOOL} needs undo: the one step that reverses it, or what is gone when nothing does.`,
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
  answerUnlogged: ' The verdict could not be logged; name it in your report.',
  answerFailed: 'god-speed: taking the item off failed; the sticky is unchanged.',
  stickyEmpty: 'the sticky is empty',
  stickyOpen: (items: readonly string[]): string => `open: ${items.join(', ')}`,

  ask: `God speed is on: decide this yourself. A ruling, one of ${RULING_TOOL}'s kinds, is logged there, the question in its question field when the user reserved the call or the ruling is rework or never; craft is decided silently.`,
} as const;
