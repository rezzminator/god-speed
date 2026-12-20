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
export const RULING_MAX = 200;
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
        noRulings: { type: 'boolean', description: 'true: you decided no fork alone in this run.' },
      },
      required: ['status', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: RULING_TOOL,
    description: 'Logs a fork you decided for the user under god speed, in the pane they read. Example: {"name": "Legacy route", "text": "Kept /export behind export.legacy; delete the key to drop it.", "question": "Keep the old /export route?"}. Answers its number, e.g. "Logged R4; 4 rulings (4 live)."',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', maxLength: NAME_MAX, description: `Its short name, ${NAME_WORDS} words at most.` },
        text: { type: 'string', maxLength: RULING_MAX, description: 'The ruling in one sentence, with how to flip it.' },
        question: { type: 'string', maxLength: QUESTION_MAX, description: 'The question you would have asked, or the thread the user left open: pins the ruling for their answer.' },
      },
      required: ['name', 'text'],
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
  offNoRulings: `No ruling logged since god speed went on: log each fork you decided alone with ${RULING_TOOL}, then end again; if you decided none, end with noRulings true.`,
  /** The end with the work: the rulings and pinned questions the report leads with, one line each. */
  offReport: (lines: readonly string[]): string => (lines.length === 0
    ? 'God speed is off. Write the report now; from the next request on, ask the user at forks again.'
    : ['God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.', ...lines].join('\n')),
  /** One ruling of the run as the end lists it, with the item it is still pinned as. */
  offRuling: (id: string, name: string, text: string, pinned?: { item: string; question: string }): string => `- ${id} ${name}: ${text}${pinned === undefined ? '' : ` (pinned as ${pinned.item}: ${pinned.question})`}`,
  /** An item still pinned whose ruling is not among the run's, as the end lists it. */
  offPinned: (heading: string, text: string, ruling?: string): string => `- ${heading}: ${text}${ruling === undefined ? '' : ` (meanwhile: ${ruling})`}`,
  offUnread: 'The rulings log could not be read: lead the report with the rulings you logged in this run and the questions still pinned.',
  offFailed: 'god-speed: ending failed; god speed may still be on. Tell the user.',
  noAnswer: 'god-speed: no answer',

  rulingSubAgent: 'Only the main chat logs rulings; return the ruling to your parent instead.',
  rulingOff: 'God speed is off: put the decision in your reply, or ask the user.',
  rulingNoName: `${RULING_TOOL} needs name: the ruling's short name, ${NAME_WORDS} words at most.`,
  rulingNoText: `${RULING_TOOL} needs text: the ruling in one sentence.`,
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

  ask: `God speed is on: decide this fork yourself and log it with ${RULING_TOOL}, the question in its question field.`,
} as const;
