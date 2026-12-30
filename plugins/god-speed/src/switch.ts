// The switch: god speed on or off for one chat, who changed it last and why, how the model ended it (`status`,
// `reason`, `isUnread`), and what the model last read about it (`told`, `hasLaw`, `restate`, `board`). Every transition is here; the adapter only stores the value ($.state, kept with the
// transcript).

import type { GodSpeed, GodSpeedStatus, GodSpeedTold, GodSpeedWho } from '../contract';
import { needsRead, needsReport } from './needs';
import type { StateLine } from './state-file';
import { REASON_MAX, STATUSES, TOOL_TEXT } from './tools';

export { STATUSES };

export type { GodSpeed };
export type Who = GodSpeedWho;
export type Told = GodSpeedTold;
export type Status = GodSpeedStatus;

export const OFF: GodSpeed = { isOn: false, since: null, by: null, reason: null, status: null, isUnread: false, requests: 0, told: null, hasLaw: false, restate: false, board: null, paneClosedAt: null, needs: [], needsRestate: false };

const WHO: readonly unknown[] = ['prompt', 'command', 'band', 'model', null];
const TOLD: readonly unknown[] = ['on', 'off', null];
/** The shape before `told`: the line still owed. */
const OLD_DUE: readonly unknown[] = ['law', 'law-again', 'lift', null];

/** A stored value as the switch, or OFF when it is absent or not one: a bad value never reads as on. A value stored before `status` and `isUnread` existed reads them as null and false, one before `board` and `paneClosedAt` both as null. */
export function switchRead(value: unknown): GodSpeed {
  if (typeof value !== 'object' || value === null) return OFF;
  const v = value as Record<string, unknown>;
  const ok = typeof v.isOn === 'boolean' && (v.since === null || typeof v.since === 'number') && WHO.includes(v.by)
    && (v.reason === null || typeof v.reason === 'string') && typeof v.requests === 'number';
  const status = v.status ?? null, isUnread = v.isUnread ?? false;
  // A switch that does not parse reads off, and keeps what the user is still needed for, and their close of the pane.
  const off: GodSpeed = { ...OFF, needs: needsRead(v.needs), needsRestate: v.needsRestate === true, paneClosedAt: typeof v.paneClosedAt === 'number' ? v.paneClosedAt : null };
  if (!ok || !(status === null || (STATUSES as readonly unknown[]).includes(status)) || typeof isUnread !== 'boolean') return off;
  const base = { isOn: v.isOn as boolean, since: v.since as number | null, by: v.by as Who | null, reason: v.reason as string | null, status: status as Status | null, isUnread, requests: v.requests as number, board: typeof v.board === 'string' ? v.board : null, paneClosedAt: typeof v.paneClosedAt === 'number' ? v.paneClosedAt : null, needs: needsRead(v.needs), needsRestate: v.needsRestate === true };
  if (TOLD.includes(v.told) && (v.hasLaw === null || typeof v.hasLaw === 'boolean') && typeof v.restate === 'boolean') {
    return { ...base, told: v.told as Told, hasLaw: v.hasLaw as boolean | null, restate: v.restate as boolean };
  }
  if (!('told' in v) && OLD_DUE.includes(v.due)) return { ...base, ...switchReadOldDue(base.isOn, base.since, v.due), hasLaw: null };
  return off;
}

/** The old shape's owed line as what the model was last told: a law still owed means it was told nothing yet. */
function switchReadOldDue(isOn: boolean, since: number | null, due: unknown): { told: Told; restate: boolean } {
  if (isOn) return { told: due === 'law' ? null : 'on', restate: due === 'law-again' };
  return { told: due === 'lift' ? 'on' : since === null ? null : 'off', restate: false };
}

/** On by one of the user's three doors. Already on: unchanged. What the model was told stays: the line owed follows from it. */
export function switchOn(s: GodSpeed, by: Exclude<Who, 'model'>, now: number): GodSpeed {
  if (s.isOn) return s;
  return { ...s, isOn: true, since: now, by, reason: null, status: null, isUnread: false, requests: 0 };
}

/**
 * Off by the user or the model. The model's tool answer already tells it, so only a user's lift leaves a line owed;
 * the model's end stays unread until the user's next prompt.
 */
export function switchOff(s: GodSpeed, by: Who, now: number, reason: string | null = null, status: Status | null = null): GodSpeed {
  if (!s.isOn) return s;
  const off: GodSpeed = { ...s, isOn: false, since: now, by, reason, status, isUnread: by === 'model', requests: s.requests };
  return by === 'model' ? { ...off, told: 'off', restate: false } : off;
}

/** The user's own prompt after the model's end: its outcome is read and leaves the band. */
export function switchAnswered(s: GodSpeed): GodSpeed {
  return s.isUnread ? { ...s, isUnread: false } : s;
}

/** After a main-chat compaction: whether the law survived the summary is unknown, and what the model knew is restated. */
export function switchCompacted(s: GodSpeed): GodSpeed {
  return { ...s, hasLaw: null, restate: true, needsRestate: s.needs.length > 0 };
}

/**
 * The switch with the state file's change, where that is newer than the restored one (a turn that never ended lost the
 * save); else `s` itself. A line no one's change wrote (`by` null: never changed, or a session's end) changes nothing. What the model knows of it is as unknown as after a compaction; a lift by the user is told.
 */
export function switchRecovered(s: GodSpeed, line: StateLine): GodSpeed {
  if (line.by === null || line.since === null || (s.since !== null && line.since <= s.since)) return s;
  const isModelEnd = !line.isOn && line.by === 'model';
  return { ...s, ...line, isUnread: isModelEnd, told: isModelEnd ? 'off' : 'on', hasLaw: null, restate: true };
}

/** Where the session's board is, and whether it has something to show. */
export type BoardAt = { path: string; hasBoard: boolean };

/**
 * The tool's answer: a sub-agent, an unknown status and a missing reason are refused; off is idempotent. An end with the
 * work done or blocked has the model bring the board (its path) to its final state and lead the report with it; one on
 * the user's word asks for that only where a board shows (`hasBoard`).
 */
export function toolLift(s: GodSpeed, call: { agentId?: string; status: unknown; reason: unknown; now: number }, board: BoardAt): { deny: string } | { text: string; next: GodSpeed } {
  if (call.agentId !== undefined) return { deny: TOOL_TEXT.offSubAgent };
  const status = STATUSES.find((known) => known === call.status);
  if (status === undefined) return { deny: TOOL_TEXT.offStatus };
  const reason = typeof call.reason === 'string' ? call.reason.trim() : '';
  if (reason === '') return { deny: TOOL_TEXT.offReason };
  const open = needsReport(s.needs);
  if (!s.isOn) return { text: TOOL_TEXT.offAlready + open, next: s };
  const next = switchOff(s, 'model', call.now, reason.slice(0, REASON_MAX), status);
  if (status === 'resolved' || status === 'blocked') return { text: TOOL_TEXT.offReport(board.path) + open, next };
  return { text: (status === 'lifted' && board.hasBoard ? TOOL_TEXT.offLiftedBoard(board.path) : TOOL_TEXT.offLifted) + open, next };
}

/** The user closed the board's pane at `now`, or opened it again (null). */
export function switchPaneClosed(s: GodSpeed, at: number | null): GodSpeed {
  return s.paneClosedAt === at ? s : { ...s, paneClosedAt: at };
}

export type CommandVerb = 'on' | 'off' | 'toggle' | 'status' | 'board';

export const COMMAND_USAGE = 'Usage: /god-speed [on|off|status|board]; bare /god-speed toggles.';

export function commandVerb(args: string): CommandVerb | undefined {
  const word = args.trim().toLowerCase();
  if (word === '') return 'toggle';
  return word === 'on' || word === 'off' || word === 'status' || word === 'board' ? word : undefined;
}

/** The status lines while another owner holds the name `/god-speed` (`isHeld`): measured on Claude Code 2.1.340, a held name typed mid-turn queues. */
export const HELD_LINE = "The standalone god-speed skill is installed too: this plugin answers /god-speed in its place and keeps it out of the model's skill list.\nTyped mid-turn, /god-speed waits for the turn to end; the band's lift works at once. Remove that skill's folder to make /god-speed immediate.";

/** `/god-speed` as typed: on only from the user's own Enter (`isUser`); off, status and board (whose answer is `board`) from anyone. */
export function commandRun(s: GodSpeed, args: string, isUser: boolean, now: number, isHeld = false, board = ''): { text: string; next: GodSpeed } {
  const verb = commandVerb(args);
  if (verb === undefined) return { text: COMMAND_USAGE, next: s };
  if (verb === 'board') return { text: board, next: s };
  if (verb === 'status') return { text: isHeld ? `${statusText(s, now)}\n${HELD_LINE}` : statusText(s, now), next: s };
  const wantOn = verb === 'on' || (verb === 'toggle' && !s.isOn);
  if (wantOn) {
    if (s.isOn) return { text: 'God speed is already on.', next: s };
    if (!isUser) return { text: 'Only the user turns god speed on, by typing /god-speed on.', next: s };
    return { text: 'God speed on: the model decides every fork alone until the work ends or you lift it.', next: switchOn(s, 'command', now) };
  }
  if (!s.isOn) return { text: 'God speed is already off.', next: s };
  return { text: 'God speed off: the model asks you at forks again.', next: switchOff(s, 'command', now) };
}

/** `12m`, `1h 05m`, `<1m`: how long ago `since` was. */
export function durationText(since: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - since) / 60_000);
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function requestsText(n: number): string {
  return `${n} ${n === 1 ? 'request' : 'requests'}`;
}

/** `just now`, `12m ago`, `1h 05m ago`: when `since` was. */
export function agoText(since: number, now: number): string {
  const duration = durationText(since, now);
  return duration === '<1m' ? 'just now' : `${duration} ago`;
}

const END_TEXT: Record<Status, string> = { resolved: 'resolved', blocked: 'blocked', lifted: 'lifted on your word', 'not-an-order': 'no order given' };

/** How god speed went off, as the user reads it: the model's status, or who lifted it. */
export function endText(s: GodSpeed): string {
  if (s.by !== 'model') return 'lifted by you';
  return s.status === null ? 'lifted by the model' : END_TEXT[s.status];
}

/** The state in one line; off after the model's end, its status, when and its reason in full. */
export function statusText(s: GodSpeed, now: number): string {
  if (!s.isOn) return s.by === 'model' && s.since !== null ? `God speed is off: ${endText(s)} ${agoText(s.since, now)}${s.reason === null ? '' : `: ${s.reason}`}` : 'God speed is off.';
  return `God speed is on: ${s.since === null ? '' : `for ${durationText(s.since, now)}, `}${requestsText(s.requests)}.`;
}

/** The toast for a change of state; only the user turns god speed on. */
export function toastText(s: GodSpeed): string {
  if (s.isOn) return '⚡ God speed on, turned on by you';
  return `○ God speed off, ${endText(s)}${s.reason === null ? '' : `: ${s.reason}`}`;
}

/** The status entry; both states. */
export function statusEntry(s: GodSpeed): string {
  return s.isOn ? '⚡ god speed on' : '○ god speed off';
}
