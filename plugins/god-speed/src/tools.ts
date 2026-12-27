// The god-speed tool as the model reads it: its name, input limits and definition, and every refusal and result line a
// call answers, with the refusal of a question call under god speed. It imports no other module of the plugin.

import type { GodSpeedStatus } from '../contract';

export const OFF_TOOL = 'god_speed_off';

/** Every way the model ends god speed, in the order its tool names them. */
export const STATUSES = ['resolved', 'blocked', 'lifted', 'not-an-order'] as const satisfies readonly GodSpeedStatus[];

export const REASON_MAX = 200;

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
];

/** Every refusal and result line the tool answers, and the refusal of a question call under god speed. */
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

  ask: 'God speed is on: decide this yourself and go on. A call the user reserved goes on the board, under what waits for their answer, with what you went on with; any other decision that changes what they get goes there with how to reverse it.',
} as const;
