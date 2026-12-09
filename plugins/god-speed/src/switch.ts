// The switch: god speed on or off for one chat, who changed it last and why, and the line the model still owes
// (`due`). Every transition is here; the adapter only stores the value ($.state, kept with the transcript).

import type { GodSpeed, GodSpeedDue, GodSpeedWho } from '../contract';

export type { GodSpeed };
export type Who = GodSpeedWho;
export type Due = GodSpeedDue;

export const OFF: GodSpeed = { isOn: false, since: null, by: null, reason: null, requests: 0, due: null };

const WHO: readonly unknown[] = ['prompt', 'command', 'band', 'model', null];
const DUE: readonly unknown[] = ['law', 'law-again', 'lift', null];

/** A stored value as the switch, or OFF when it is absent or not one: a bad value never reads as on. */
export function switchRead(value: unknown): GodSpeed {
  if (typeof value !== 'object' || value === null) return OFF;
  const v = value as Record<string, unknown>;
  const ok = typeof v.isOn === 'boolean' && (v.since === null || typeof v.since === 'number') && WHO.includes(v.by)
    && (v.reason === null || typeof v.reason === 'string') && typeof v.requests === 'number' && DUE.includes(v.due);
  return ok ? { isOn: v.isOn as boolean, since: v.since as number | null, by: v.by as Who | null, reason: v.reason as string | null, requests: v.requests as number, due: v.due as Due } : OFF;
}

/** On by one of the user's three doors; the law is due. Already on: unchanged. */
export function switchOn(s: GodSpeed, by: Exclude<Who, 'model'>, now: number): GodSpeed {
  if (s.isOn) return s;
  return { isOn: true, since: now, by, reason: null, requests: 0, due: 'law' };
}

/** Off by the user or the model. The model's tool answer already tells it, so only a user's lift leaves a line due. */
export function switchOff(s: GodSpeed, by: Who, now: number, reason: string | null = null): GodSpeed {
  if (!s.isOn) return s;
  return { isOn: false, since: now, by, reason, requests: s.requests, due: by === 'model' ? null : 'lift' };
}

/** After a main-chat compaction the law left the context: it is due again while on. */
export function switchCompacted(s: GodSpeed): GodSpeed {
  return s.isOn ? { ...s, due: 'law-again' } : s;
}

export const REASON_MAX = 200;

/** The tool's answer: a sub-agent and a missing reason are refused; off is idempotent. */
export function toolLift(s: GodSpeed, call: { agentId?: string; reason: unknown; now: number }): { deny: string } | { text: string; next: GodSpeed } {
  if (call.agentId !== undefined) return { deny: 'Only the main chat may lift god speed; report the reason to it instead.' };
  const reason = typeof call.reason === 'string' ? call.reason.trim() : '';
  if (reason === '') return { deny: 'god_speed_off needs a reason: what the user said, or why the phrase was no order.' };
  if (!s.isOn) return { text: 'God speed is already off; nothing changed.', next: s };
  return { text: 'God speed is off. Ask the user at forks again.', next: switchOff(s, 'model', call.now, reason.slice(0, REASON_MAX)) };
}

export type CommandVerb = 'on' | 'off' | 'toggle' | 'status';

export const COMMAND_USAGE = 'Usage: /god-speed [on|off|status]; bare /god-speed toggles.';

export function commandVerb(args: string): CommandVerb | undefined {
  const word = args.trim().toLowerCase();
  if (word === '') return 'toggle';
  return word === 'on' || word === 'off' || word === 'status' ? word : undefined;
}

/** The status lines while another owner holds the name `/god-speed` (`isHeld`): measured on Claude Code 2.1.340, a held name typed mid-turn queues. */
export const HELD_LINE = "The standalone god-speed skill is installed too: this plugin answers /god-speed in its place and keeps it out of the model's skill list.\nTyped mid-turn, /god-speed waits for the turn to end; the band's lift works at once. Remove that skill's folder to make /god-speed immediate.";

/** `/god-speed` as typed: on only from the user's own Enter (`isUser`); off and status from anyone. */
export function commandRun(s: GodSpeed, args: string, isUser: boolean, now: number, isHeld = false): { text: string; next: GodSpeed } {
  const verb = commandVerb(args);
  if (verb === undefined) return { text: COMMAND_USAGE, next: s };
  if (verb === 'status') return { text: isHeld ? `${statusText(s, now)}\n${HELD_LINE}` : statusText(s, now), next: s };
  const wantOn = verb === 'on' || (verb === 'toggle' && !s.isOn);
  if (wantOn) {
    if (s.isOn) return { text: 'God speed is already on.', next: s };
    if (!isUser) return { text: 'Only the user turns god speed on, by typing /god-speed on.', next: s };
    return { text: 'God speed on: the model decides every fork alone until you lift it.', next: switchOn(s, 'command', now) };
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

export function statusText(s: GodSpeed, now: number): string {
  if (!s.isOn) return 'God speed is off.';
  return `God speed is on: ${s.since === null ? '' : `for ${durationText(s.since, now)}, `}${requestsText(s.requests)}.`;
}

/** Who did it, as the user reads it. */
export function whoText(by: Who | null): string {
  return by === 'model' ? 'the model' : 'you';
}

/** The toast for a change of state. */
export function toastText(s: GodSpeed): string {
  if (s.isOn) return `⚡ God speed on, turned on by ${whoText(s.by)}`;
  return `○ God speed off, lifted by ${whoText(s.by)}${s.reason === null ? '' : `: ${s.reason}`}`;
}

/** The status entry; both states. */
export function statusEntry(s: GodSpeed): string {
  return s.isOn ? '⚡ god speed on' : '○ god speed off';
}
