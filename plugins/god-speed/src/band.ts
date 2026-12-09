import { durationText, requestsText, type GodSpeed } from './switch';

// The band above the prompt, laid out as plain data: one row in both states, never wrapped. On, the title stays and
// the facts after it drop right to left as the row narrows; the lift button goes only when the title alone is left.
// Off, the hint drops first, then the lift note shortens.

export type BandMode = 'always' | 'on' | 'never';
export type TitlePiece = { text: string; lit: boolean };
export type BandOn = { kind: 'on'; title: TitlePiece[]; facts: string; lift: boolean };
export type BandOff = { kind: 'off'; text: string };
export type BandView = { columns: number; now: number; frame: number; isWorking: boolean; motion: boolean; mode: BandMode };

export const TITLE = ' ⚡ GOD SPEED ';
export const LIFT_LABEL = 'lift';
export const REMINDER = 'decides every fork, never asks';
export const OFF_TEXT = '○ god speed off';
export const OFF_HINT = 'type god speed or /god-speed on';
/** How long the off row names who lifted god speed and why. */
export const LIFT_NOTE_MS = 10 * 60_000;
const SEP = ' · ';
/** The lit stretch of the sweep, in characters. */
const SWEEP = 3;

/** Terminal cells: ⚡ takes two. */
export function cells(text: string): number {
  return Array.from(text).reduce((n, ch) => n + (ch === '⚡' ? 2 : 1), 0);
}

const TITLE_CELLS = cells(TITLE);
/** A space and `[ lift ]`. */
const LIFT_CELLS = 1 + LIFT_LABEL.length + 4;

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

function liftNote(s: GodSpeed, now: number): string | undefined {
  if (s.isOn || s.since === null || s.by === null || now - s.since >= LIFT_NOTE_MS) return undefined;
  const minutes = Math.floor(Math.max(0, now - s.since) / 60_000);
  const ago = minutes < 1 ? 'just now' : `${minutes}m ago`;
  return s.by === 'model' ? `lifted by the model ${ago}: ${s.reason ?? ''}` : `lifted by you ${ago}`;
}

/** The row, or null where the band shows nothing for this state. */
export function bandLayout(s: GodSpeed, view: BandView): BandOn | BandOff | null {
  if (view.mode === 'never' || (view.mode === 'on' && !s.isOn)) return null;
  const width = Math.max(0, view.columns);
  if (s.isOn) {
    const lift = width >= TITLE_CELLS + LIFT_CELLS;
    let room = width - TITLE_CELLS - (lift ? LIFT_CELLS : 0), facts = '';
    for (const fact of [`on ${s.since === null ? '<1m' : durationText(s.since, view.now)}`, requestsText(s.requests), REMINDER]) {
      const piece = SEP + fact;
      if (cells(piece) > room) break;
      facts += piece;
      room -= cells(piece);
    }
    return { kind: 'on', title: titlePieces(view.frame, view.isWorking && view.motion), facts, lift };
  }
  const note = liftNote(s, view.now);
  const base = note === undefined ? OFF_TEXT : OFF_TEXT + SEP + note;
  if (cells(base + SEP + OFF_HINT) <= width) return { kind: 'off', text: base + SEP + OFF_HINT };
  return { kind: 'off', text: cells(base) <= width ? base : Array.from(base).slice(0, Math.max(0, width - 1)).join('') + '…' };
}
