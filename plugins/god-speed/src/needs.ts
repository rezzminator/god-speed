import type { GodSpeed, Need } from '../contract';
import { MEANWHILE_MAX, NEED_MAX, NEEDS_MAX, TOOL_TEXT } from './tools';

// What only the user can give: the list the model sends whole, as the switch keeps it (with the transcript, so a
// compaction and a resume bring it back), and every line that names it. The pane at the chat's right shows it first, over the
// board; the band counts it (src/band.ts).

export type { Need };

// Control characters, and the bidirectional controls that would reorder what the block shows.
const oneLine = (text: string): string => text.replace(/[\s\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
const length = (text: string): number => Array.from(text).length;

/** The sent list as kept: each field one line, a blank `meanwhile` and a repeated need dropped; or why it is refused. */
export function needsParse(input: unknown): { deny: string } | { needs: Need[] } {
  if (!Array.isArray(input)) return { deny: TOOL_TEXT.needsList };
  if (input.length > NEEDS_MAX) return { deny: TOOL_TEXT.needsMany(input.length) };
  const needs: Need[] = [];
  for (const [at, entry] of input.entries()) {
    const { need, meanwhile } = (typeof entry === 'object' && entry !== null ? entry : {}) as { need?: unknown; meanwhile?: unknown };
    const text = typeof need === 'string' ? oneLine(need) : '';
    if (text === '') return { deny: TOOL_TEXT.needMissing(at + 1) };
    if (meanwhile !== undefined && typeof meanwhile !== 'string') return { deny: TOOL_TEXT.meanwhileNotText(at + 1) };
    const other = oneLine(meanwhile ?? '');
    if (length(text) > NEED_MAX) return { deny: TOOL_TEXT.needLong(at + 1, length(text)) };
    if (length(other) > MEANWHILE_MAX) return { deny: TOOL_TEXT.meanwhileLong(at + 1, length(other)) };
    if (!needs.some((kept) => kept.need === text)) needs.push(other === '' ? { need: text } : { need: text, meanwhile: other });
  }
  return { needs };
}

/** A stored list; absent or not one reads empty, and an entry that is no need drops alone. */
export function needsRead(value: unknown): Need[] {
  if (!Array.isArray(value)) return [];
  const kept = value.filter((entry) => !('deny' in needsParse([entry]))).slice(0, NEEDS_MAX);
  const read = needsParse(kept);
  return 'deny' in read ? [] : read.needs;
}

/** How many of a stored switch's needs `needsRead` leaves out; a list that is none counts as one. */
export function needsUnread(stored: unknown): number {
  const needs = typeof stored === 'object' && stored !== null ? (stored as { needs?: unknown }).needs : undefined;
  if (needs === undefined) return 0;
  return Array.isArray(needs) ? needs.length - needsRead(needs).length : 1;
}

/** The tool's answer to one call: the switch after it (itself when the list is the same) and the needs not shown before. */
export function needsCall(s: GodSpeed, call: { agentId?: string; needs: unknown }): { deny: string } | { text: string; next: GodSpeed; fresh: Need[] } {
  if (call.agentId !== undefined) return { deny: TOOL_TEXT.needSubAgent };
  const read = needsParse(call.needs);
  if ('deny' in read) return read;
  const { needs } = read;
  const text = needs.length === 0 ? TOOL_TEXT.needsCleared : TOOL_TEXT.needsShown(needs.length);
  const isSame = JSON.stringify(needs) === JSON.stringify(s.needs) && !s.needsRestate;
  const fresh = needs.filter(({ need }) => !s.needs.some((shown) => shown.need === need));
  return { text, next: isSame ? s : { ...s, needs, needsRestate: false }, fresh };
}

const numbered = (needs: readonly Need[]): string => needs.map(({ need }, at) => `(${at + 1}) ${need}`).join(' ');

/** The one line a prompt of the user's, or the first request after a compaction, carries while needs are open. */
export function needsLine(needs: readonly Need[]): string {
  return TOOL_TEXT.needsOpen(numbered(needs));
}

/** What god speed's end adds to its answer: the open needs, or nothing. */
export function needsReport(needs: readonly Need[]): string {
  return needs.length === 0 ? '' : ` ${TOOL_TEXT.needsReport(numbered(needs))}`;
}

/** Lines told to the model as the log keeps them: each cut to its first 160 characters, the open needs without their texts. */
export function linesLogged(lines: readonly string[]): string[] {
  return lines.map((line) => (line.startsWith(TOOL_TEXT.needsOpenHead) ? TOOL_TEXT.needsOpenHead : line.split('\n')[0]!.slice(0, 160)));
}

/** The title of a need's native notification. */
export const NEEDS_TITLE = 'NEEDS YOU';

export function needToast(need: Need): string {
  return `Needs you: ${need.need}`;
}
