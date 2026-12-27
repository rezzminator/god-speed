// The god-speed tools as the model reads them: their names, input limits and definitions, and every refusal and result line a
// call answers, with the refusal of a question call under god speed. It imports no other module of the plugin.

import type { GodSpeedStatus } from '../contract';

export const OFF_TOOL = 'god_speed_off';
export const NEED_TOOL = 'god_speed_need';

/** Every way the model ends god speed, in the order its tool names them. */
export const STATUSES = ['resolved', 'blocked', 'lifted', 'not-an-order'] as const satisfies readonly GodSpeedStatus[];

export const REASON_MAX = 200;
export const NEEDS_MAX = 5;
export const NEED_MAX = 200;
export const MEANWHILE_MAX = 120;

export type ToolDefinition = {
  name: string;
  description: string;
  isDeferred: false;
  inputSchema: { type: 'object'; properties: Record<string, Record<string, unknown>>; required: string[]; additionalProperties: false };
};

/** The definitions the plugin registers; each sits in every main chat's context, so each says only what a call needs. */
export const TOOLS: ToolDefinition[] = [
  {
    name: OFF_TOOL,
    description: 'Ends god speed, as the last call before the board\'s final rewrite and your report. Example: {"status": "resolved", "reason": "export built, 214 tests pass"}. Answers what to do before the report.',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: [...STATUSES], description: 'resolved: done and verified; blocked: a blocker stops the rest; lifted: the user lifted it in words; not-an-order: the prompt only mentioned the phrase.' },
        reason: { type: 'string', maxLength: REASON_MAX, description: 'One line the user reads beside the status.' },
      },
      required: ['status', 'reason'],
      additionalProperties: false,
    },
  },
  {
    name: NEED_TOOL,
    description: 'Lists needs above the prompt — call the moment the work needs an answer, login, permission or approval only the user can give, and again as each is given. Send the whole list, [] once nothing is left; never wait, the work goes on. Example: {"needs": [{"need": "Run `gh auth login`", "meanwhile": "writing the docs"}]}. Returns how many are shown; a refusal says why and keeps the old list. Not for a fork you can settle → decide it.',
    isDeferred: false,
    inputSchema: {
      type: 'object',
      properties: {
        needs: {
          type: 'array',
          maxItems: NEEDS_MAX,
          items: {
            type: 'object',
            properties: {
              need: { type: 'string', maxLength: NEED_MAX, description: 'A question or an act, plain and complete on its own.' },
              meanwhile: { type: 'string', maxLength: MEANWHILE_MAX, description: 'What the work goes on with.' },
            },
            required: ['need'],
            additionalProperties: false,
          },
        },
      },
      required: ['needs'],
      additionalProperties: false,
    },
  },
];

/** Every refusal and result line the tools answer, the lines naming open needs, and the refusal of a question call under god speed. */
export const TOOL_TEXT = {
  offSubAgent: 'Only the main chat may end god speed; report the reason to it instead.',
  offStatus: `${OFF_TOOL} needs a status: ${STATUSES.slice(0, -1).join(', ')} or ${STATUSES[STATUSES.length - 1]}.`,
  offReason: `${OFF_TOOL} needs a reason: the one line the user reads beside the status.`,
  offAlready: 'God speed is already off; nothing changed.',
  offLifted: 'God speed is off. Ask the user at forks again.',
  /** The end with the work: the board's last rewrite, then the report. */
  offReport: (board: string): string => `God speed is off. Rewrite the board ${board} to its final state now: what is done, nothing still running, and every decision, assumption, skipped step and open question your report will name, since the user may read the board alone. Then write the report, leading with the decisions and open questions on the board; from the next request on, ask the user at forks again.`,
  /** An end on the user's word, while a board shows how far the work got. */
  offLiftedBoard: (board: string): string => `God speed is off. Rewrite the board ${board} once more, to where the work stops; then ask the user at forks again.`,
  offFailed: 'god-speed: ending failed; god speed may still be on. Tell the user.',
  noAnswer: 'god-speed: no answer',
  needSubAgent: 'Only the main chat lists what the user is needed for; return it to your parent instead.',
  needsList: `${NEED_TOOL} needs \`needs\`: the whole list, [] to clear it. The list is unchanged.`,
  needsMany: (sent: number): string => `${NEED_TOOL} holds at most ${NEEDS_MAX} needs; ${sent} were sent. The list is unchanged.`,
  needMissing: (at: number): string => `${NEED_TOOL}: need ${at} has no \`need\` text. The list is unchanged.`,
  meanwhileNotText: (at: number): string => `${NEED_TOOL}: need ${at}'s meanwhile is not text. The list is unchanged.`,
  needLong: (at: number, chars: number): string => `${NEED_TOOL}: need ${at} is ${chars} characters; the most is ${NEED_MAX}. The list is unchanged.`,
  meanwhileLong: (at: number, chars: number): string => `${NEED_TOOL}: need ${at}'s meanwhile is ${chars} characters; the most is ${MEANWHILE_MAX}. The list is unchanged.`,
  needsShown: (n: number): string => `Shown above the user's prompt: ${n} ${n === 1 ? 'need' : 'needs'}. The work goes on: do not wait for an answer.`,
  needsCleared: 'Cleared: nothing is shown as needed from the user. The work goes on.',
  needsOpenHead: 'Still shown to the user as needed from them:',
  needsOpen: (list: string): string => `${TOOL_TEXT.needsOpenHead} ${list} Where this answers one, apply it and send ${NEED_TOOL} the list that is left ([] when none).`,
  needsReport: (list: string): string => `Only the user can give these, still shown above their prompt; put them first among your report's open questions: ${list}`,
  needFailed: 'god-speed: listing what you need from the user failed; say it in your report instead.',

  ask: 'God speed is on: decide this yourself and go on. A call the user reserved goes on the board, under what waits for their answer, with what you went on with, and what only they can give goes into god_speed_need at once; any other decision that changes what they get goes there with how to reverse it.',
} as const;
