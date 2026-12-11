import { stickyCountText } from './sticky';
import { agoText, durationText, endText, requestsText, type GodSpeed } from './switch';

// The band above the prompt, laid out as plain data: one row in both states, never wrapped. On, the facts drop right
// to left as the row narrows, then the lift button, then the trail and cap: the title always stays.
// Off, the hint drops first, then the end note shortens; the model's outcome shows until the user's next prompt, and
// while it does the off row is drawn even where the band otherwise hides off.

export type BandMode = 'always' | 'on' | 'never';
export type TitlePiece = { text: string; lit: boolean };
export type Tone = 'strong' | 'plain' | 'quiet' | 'sep';
export type Piece = { text: string; tone: Tone };
export type BandOn = { kind: 'on'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[]; lift: boolean };
/** The off row's colour: dim, or while the model's outcome shows, green for resolved, red for blocked, plain otherwise. */
export type OffTone = 'dim' | 'plain' | 'success' | 'error';
export type BandOff = { kind: 'off'; indent: number; text: string; tone: OffTone };
/** `sticky`: the items on the sticky, a fact while on and non-empty; `rulings`: the log's count text, '' while it is empty. */
export type BandView = { columns: number; now: number; frame: number; isWorking: boolean; motion: boolean; mode: BandMode; sticky: number; rulings: string };

export const TITLE = ' ↯ GOD SPEED ';
export const LIFT_LABEL = 'lift';
export const REMINDER = 'decides every fork, never asks';
export const OFF_TEXT = '○ god speed off';
export const OFF_HINT = 'type god speed or /god-speed on';
/** How long the off row names the user's own lift. */
export const LIFT_NOTE_MS = 10 * 60_000;
const SEP = ' · ';
/** The lit stretch of the sweep, in characters. */
const SWEEP = 3;

/** Terminal cells: ⚡ takes two. */
export function cells(text: string): number {
  return Array.from(text).reduce((n, ch) => n + (ch === '⚡' ? 2 : 1), 0);
}

/** The fade into the pill, and the half-cell cap after it. */
const TRAIL_STILL = '  ░▒▓';
const TRAIL_SWEEP = [TRAIL_STILL, ' ░░▒▓', '░ ░▒▓', TRAIL_STILL];
const CAP_CELLS = 1;
const HEAD_CELLS = cells(TRAIL_STILL) + cells(TITLE) + CAP_CELLS;
/** Two spaces and `[ lift ]`. */
const LIFT_CELLS = 2 + LIFT_LABEL.length + 4;
/** The off row's left indent, when the width allows it. */
const OFF_INDENT = 2;

/** The trail at `frame`; always 5 cells. */
export function trailAt(frame: number, sweeping: boolean): string {
  return sweeping ? TRAIL_SWEEP[frame % TRAIL_SWEEP.length]! : TRAIL_STILL;
}

/** The title split around the sweep's lit stretch at `frame`; one unlit piece when still. */
export function titlePieces(frame: number, sweeping: boolean): TitlePiece[] {
  const chars = Array.from(TITLE);
  if (!sweeping) return [{ text: TITLE, lit: false }];
  const at = (frame % (chars.length + SWEEP)) - SWEEP;
  const from = Math.max(0, at), to = Math.max(0, Math.min(chars.length, at + SWEEP));
  return [
    { text: chars.slice(0, from).join(''), lit: false },
    { text: chars.slice(from, to).join(''), lit: true },
    { text: chars.slice(to).join(''), lit: false },
  ].filter((piece) => piece.text !== '');
}

/** Whether the off row carries the model's outcome: it ended god speed and the user has not prompted since. */
function outcomeShows(s: GodSpeed): boolean {
  return !s.isOn && s.by === 'model' && s.since !== null && s.isUnread;
}

/** How god speed went off: the model's outcome while unread, the user's own lift for ten minutes. */
function endNote(s: GodSpeed, now: number): string | undefined {
  if (s.isOn || s.since === null || s.by === null) return undefined;
  if (s.by === 'model') return outcomeShows(s) ? `${endText(s)} ${agoText(s.since, now)}: ${s.reason ?? ''}` : undefined;
  return now - s.since >= LIFT_NOTE_MS ? undefined : `${endText(s)} ${agoText(s.since, now)}`;
}

function offTone(s: GodSpeed): OffTone {
  if (!outcomeShows(s)) return 'dim';
  return s.status === 'resolved' ? 'success' : s.status === 'blocked' ? 'error' : 'plain';
}

/** The row, or null where the band shows nothing for this state. */
export function bandLayout(s: GodSpeed, view: BandView): BandOn | BandOff | null {
  if (view.mode === 'never' || (view.mode === 'on' && !s.isOn && !outcomeShows(s))) return null;
  const width = Math.max(0, view.columns);
  if (s.isOn) {
    const sweeping = view.isWorking && view.motion;
    const title = titlePieces(view.frame, sweeping);
    if (width < HEAD_CELLS) return { kind: 'on', trail: '', title, cap: false, facts: [], lift: false };
    const lift = width >= HEAD_CELLS + LIFT_CELLS;
    let room = lift ? width - HEAD_CELLS - LIFT_CELLS : 0;
    const facts: Piece[] = [];
    const wanted: Piece[] = [
      { text: `on ${s.since === null ? '<1m' : durationText(s.since, view.now)}`, tone: 'strong' },
      ...(view.sticky > 0 ? [{ text: stickyCountText(view.sticky), tone: 'strong' as const }] : []),
      ...(view.rulings !== '' ? [{ text: view.rulings, tone: 'strong' as const }] : []),
      { text: requestsText(s.requests), tone: 'plain' },
      { text: REMINDER, tone: 'quiet' },
    ];
    for (const fact of wanted) {
      const sep = facts.length === 0 ? ' ' : SEP;
      if (cells(sep + fact.text) > room) break;
      facts.push({ text: sep, tone: 'sep' }, fact);
      room -= cells(sep + fact.text);
    }
    return { kind: 'on', trail: trailAt(view.frame, sweeping), title, cap: true, facts, lift };
  }
  const note = endNote(s, view.now), tone = offTone(s);
  const base = note === undefined ? OFF_TEXT : OFF_TEXT + SEP + note;
  const indent = width >= cells(OFF_TEXT) + OFF_INDENT ? OFF_INDENT : 0;
  const room = width - indent;
  if (cells(base + SEP + OFF_HINT) <= room) return { kind: 'off', indent, text: base + SEP + OFF_HINT, tone };
  return { kind: 'off', indent, text: cells(base) <= room ? base : Array.from(base).slice(0, Math.max(0, room - 1)).join('') + '…', tone };
}
