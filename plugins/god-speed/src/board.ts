// The board: one Markdown file per session that the model rewrites whole with its file tools, drawn in the pane at the
// chat's right, under what only the user can give (src/needs.ts). Every rule is here: where the file is, which calls on it
// need no permission, what the pane draws of it, when the pane opens, and when the model is reminded to rewrite it. The
// adapter reads the file and never writes it.

import { stateFilePath } from './state-file';
import type { GodSpeed } from '../contract';

const BOARD_NAME = 'board.md';
/** The largest board drawn: a page of about 25 short lines is a hundredth of it. */
export const BOARD_MAX_BYTES = 64 * 1024;
export const BOARD_UNDRAWN = 'The board is written; this terminal is too narrow to open it by itself: /god-speed board shows it';

/** The session's board, absolute: `board.{session}.md` in the state file's folder, the default's when the state file is off (''); a relative folder is under `root`. */
export function boardFilePath(stateFile: string, defaultStateFile: string, sessionId: string, home: string | undefined, root: string): string {
  const base = stateFile === '' ? defaultStateFile : stateFile;
  const path = stateFilePath(base.slice(0, Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\')) + 1) + BOARD_NAME, sessionId, home);
  return /^(\/|[A-Za-z]:[\\/])/.test(path) ? path : `${root.replace(/\/+$/, '')}/${path.replace(/^\.\//, '')}`;
}

const FILE_TOOLS: readonly string[] = ['Read', 'Write', 'Edit'];

/** Whether a permission question is one of the main chat's file tools on the board itself, its path spelled exactly as the model was given it. */
export function boardCallNamed(call: { tool: string; input: unknown; agentId?: string }, board: string): boolean {
  if (call.agentId !== undefined || !FILE_TOOLS.includes(call.tool) || typeof call.input !== 'object' || call.input === null) return false;
  return (call.input as { file_path?: unknown }).file_path === board;
}

/** The board as last looked at: absent, its text, or the one line the pane shows in its place and `fault`, its log row's. */
export type Board = { kind: 'absent' } | { kind: 'text'; text: string } | { kind: 'fault'; event: 'board-oversized' | 'board-unreadable'; line: string };

export const boardOversized = (path: string, size: number): Board => ({ kind: 'fault', event: 'board-oversized', line: `The board is too large to show: ${Math.ceil(size / 1024)} KB, over ${BOARD_MAX_BYTES / 1024} KB. It is at ${path}` });
export const boardUnreadable = (path: string, why: string): Board => ({ kind: 'fault', event: 'board-unreadable', line: `The board could not be read (${why}). It is at ${path}` });

/** The file's text as the pane draws it: no control character but tab and newline, which a drawing refuses; blank counts as absent. */
export function boardText(raw: string): Board {
  const text = raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\ufeff]/g, '').trim();
  return text === '' ? { kind: 'absent' } : { kind: 'text', text };
}

/** Whether the pane may open: for a new need always; for a board over the user's own close only when it changes (`isChange`) in a run that began after it. */
export function boardPaneAllowed(s: GodSpeed, isChange: boolean, isNewNeed = false): boolean {
  return isNewNeed || s.paneClosedAt === null || (isChange && s.isOn && s.since !== null && s.since > s.paneClosedAt);
}

/**
 * How the board keeps pace with a run: when its file last changed, when the model was last reminded, the main chat's
 * tool results since either or the run's start (`steps`) and since the change alone (`sinceChange`), and the reminders
 * no change has answered.
 */
export type BoardPace = { changedAt: number | null; remindedAt: number | null; steps: number; sinceChange: number; unanswered: number };

export const DUE_STEPS = 3;
export const DUE_MS = 60_000;
export const DUE_MAX_STEPS = 24;
export const DUE_MAX_MS = 10 * 60_000;

/**
 * The reminder a main-chat tool result carries, null for none: at a run's third result while the run has no board, then
 * at three results or a minute after the later of the board's change and the last reminder. Each reminder no change
 * answered doubles both limits, up to 24 results and ten minutes, so a board rightly unchanged is not nagged; the first
 * one of a run with no board does not count. One line, added after what the model already read, so the prompt cache
 * holds.
 */
export function boardReminder(s: GodSpeed, pace: BoardPace, now: number): string | null {
  if (!s.isOn || s.since === null || s.board === null) return null;
  const since = s.since, isWritten = pace.changedAt !== null && pace.changedAt >= since;
  const reminded = pace.remindedAt !== null && pace.remindedAt >= since ? pace.remindedAt : null;
  if (!isWritten && reminded === null) return pace.steps < DUE_STEPS ? null : `god-speed: write the board ${s.board} now: the goal, where the work stands, what comes next.`;
  const slower = 2 ** Math.max(0, pace.unanswered - (isWritten ? 0 : 1));
  const age = now - Math.max(isWritten ? pace.changedAt! : since, reminded ?? since);
  if (pace.steps < Math.min(DUE_STEPS * slower, DUE_MAX_STEPS) && age < Math.min(DUE_MS * slower, DUE_MAX_MS)) return null;
  return isWritten
    ? `god-speed: ${pace.sinceChange} ${pace.sinceChange === 1 ? 'result' : 'results'} since the board was last written. Where a part is finished or something is decided that it does not show yet, rewrite it whole before the next part: ${s.board}`
    : `god-speed: this run still has no board: write ${s.board}`;
}

/**
 * The line an errored Write or Edit of the board's own path carries, null for none: while god speed is on, and in the
 * turn that switched it off (begun at `turnAt`), whose last rewrite follows the switch. Claude Code refuses such a call
 * after a compaction until the file is read again.
 */
export function boardWriteRefused(call: { tool: string; filePath: unknown; agentId?: string }, board: string, s: GodSpeed, turnAt: number | null): string | null {
  if (call.tool === 'Read' || !boardCallNamed({ tool: call.tool, input: { file_path: call.filePath }, agentId: call.agentId }, board)) return null;
  if (!s.isOn && (s.since === null || turnAt === null || s.since < turnAt)) return null;
  return `god-speed: that write did not land, so the user still sees the old board. Read ${board}, then write it whole again before anything else.`;
}
