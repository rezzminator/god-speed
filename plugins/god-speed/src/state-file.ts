import type { GodSpeed } from './switch';

// The state file other status lines read: one JSON line per session, rewritten on every change and never read back,
// so no file can turn god speed on. Its path follows thinking-harder's `stateFile`: `~/` is the home directory, and the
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

/** The file's one line: state, since when (ISO, null before the first change), who changed it, the model's status and reason for its end. */
export function stateFileLine(s: GodSpeed): string {
  return JSON.stringify({ version: 1, state: s.isOn ? 'on' : 'off', since: s.since === null ? null : new Date(s.since).toISOString(), by: s.by, status: s.status, reason: s.reason }) + '\n';
}
