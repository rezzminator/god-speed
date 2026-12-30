import type { GodSpeed } from './switch';
import { STATUSES } from './tools';

// The state file other status lines read: one JSON line per session, rewritten on every change. It is read back at a
// session's start and at a resume, where its change is newer than the switch the resume restored (`switchRecovered`). Its path follows thinking-harder's `stateFile`: `~/` is the home directory, and the
// session id goes before the extension (state.json -> state.<session>.json).

export function stateFilePath(base: string, sessionId: string, home: string | undefined): string {
  if (sessionId === '') throw new Error('god-speed: empty session id; cannot name the state file');
  let path = base;
  if (path === '~' || path.startsWith('~/')) {
    if (home === undefined || home === '') throw new Error(`god-speed: the state file ${base} needs the home directory, which is not set`);
    path = home.replace(/\/+$/, '') + path.slice(1);
  }
  const safe = sessionId.replace(/[^A-Za-z0-9_-]/g, '_');
  const slash = path.lastIndexOf('/');
  const dir = path.slice(0, slash + 1), name = path.slice(slash + 1), dot = name.lastIndexOf('.');
  return dot <= 0 ? `${dir}${name}.${safe}` : `${dir}${name.slice(0, dot)}.${safe}${name.slice(dot)}`;
}

const fields = (s: StateLine) => ({ state: s.isOn ? 'on' : 'off', since: s.since === null ? null : new Date(s.since).toISOString(), by: s.by, status: s.status, reason: s.reason });

/**
 * The file's one line: state, since when (ISO, null before the first change), who changed it, the model's status and reason
 * for its end. The line a session's end writes reads off and carries the switch as it stood under `kept`.
 */
export function stateFileLine(s: GodSpeed, kept?: GodSpeed): string {
  return JSON.stringify({ version: 1, ...fields(s), ...(kept === undefined ? {} : { kept: fields(kept) }) }) + '\n';
}

/** What a line says of the switch. */
export type StateLine = Pick<GodSpeed, 'isOn' | 'since' | 'by' | 'status' | 'reason'>;

const BY: readonly unknown[] = ['prompt', 'command', 'band', 'model', null];
/** Only the user turns god speed on: an `on` line names one of their doors. */
const USER_DOORS: readonly unknown[] = ['prompt', 'command', 'band'];

/** The switch of the line `stateFileLine` wrote, its `kept` one where it has one; anything else throws what is wrong with it, never quoting the file. */
export function stateFileParse(text: string): StateLine {
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { throw new Error('not JSON'); }
  const v = record(value);
  if (v.version !== 1) throw new Error('not a version 1 line');
  const line = switchFields(v);
  return v.kept === undefined ? line : switchFields(record(v.kept));
}

const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;

function switchFields(v: Record<string, unknown>): StateLine {
  if (v.state !== 'on' && v.state !== 'off') throw new Error('bad state');
  const since = typeof v.since === 'string' ? Date.parse(v.since) : null;
  if (v.since !== null && !Number.isFinite(since)) throw new Error('bad since');
  if (!BY.includes(v.by)) throw new Error('bad by');
  if (!(v.status === null || (STATUSES as readonly unknown[]).includes(v.status))) throw new Error('bad status');
  if (!(v.reason === null || typeof v.reason === 'string')) throw new Error('bad reason');
  if (v.state === 'on' && (since === null || !USER_DOORS.includes(v.by))) throw new Error('on, but not by the user');
  return { isOn: v.state === 'on', since, by: v.by as StateLine['by'], status: v.status as StateLine['status'], reason: v.reason };
}
