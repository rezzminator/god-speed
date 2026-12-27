import { agoText, durationText, endText, requestsText, type GodSpeed } from './switch';

// The band above the prompt, laid out as plain data: one row in every state, never wrapped. On, the facts drop right
// to left as the row narrows, then the lift button, then the trail and cap: the title always stays.
// The model's outcome keeps that pill until the user's next prompt, drawn even where the band otherwise hides off:
// its hint drops first, then the reason shortens, then the facts drop right to left.
// Off with nothing unread is one dim line: the hint drops first, then the note of the user's own lift
// shortens.
// Open needs come first in whichever row shows, before every other fact and the lift button. Where no band shows, or none
// with room for them, they are a line of their own (`needs`).

export type BandMode = 'always' | 'on' | 'never';
export type TitlePiece = { text: string; lit: boolean };
/** `success` and `error` colour the model's outcome: green for resolved, red for blocked. */
export type Tone = 'strong' | 'plain' | 'quiet' | 'sep' | 'success' | 'error';
export type Piece = { text: string; tone: Tone };
export type BandOn = { kind: 'on'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[]; lift: boolean };
export type BandOutcome = { kind: 'outcome'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[] };
export type BandOff = { kind: 'off'; indent: number; text: string };
export type BandNeeds = { kind: 'needs'; indent: number; text: string };
export type BandView = { columns: number; now: number; frame: number; isWorking: boolean; motion: boolean; mode: BandMode; needsPlace: NeedsPlace };

export const TITLE = ' ↯ GOD SPEED ';
/** Before the needs' own line, as `○` stands before the off row. */
export const NEEDS_DOT = '●';
export const LIFT_LABEL = 'lift';
export const REMINDER = 'decides every fork, never asks';
export const OFF_TEXT = '○ god speed off';
export const OFF_HINT = 'type god speed or /god-speed on';
/** How long the off row names the user's own lift. */
export const LIFT_NOTE_MS = 10 * 60_000;
const SEP = ' · ';
/** The lit stretch of the sweep, in characters. */
const SWEEP = 3;

/** Emoji (⚡ too) and East Asian wide characters. */
const WIDE = /[\p{Emoji_Presentation}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u;

/** Terminal cells: a wide character takes two. */
export function cells(text: string): number {
  return Array.from(text).reduce((n, ch) => n + (WIDE.test(ch) ? 2 : 1), 0);
}

/** Where the needs show: in the pane at the right, in the pane elsewhere on screen, or nowhere until the user opens it. */
export type NeedsPlace = 'right' | 'panel' | 'closed';

/** The needs in one line, whole and its shorter forms (the last is the count alone), or null with none open: how many, and where they are or the way in. */
export function needsMention(count: number, place: NeedsPlace): { whole: string; shorter: string[] } | null {
  if (count === 0) return null;
  const short = `${count} ${count === 1 ? 'needs' : 'need'} you`;
  // With the pane closed the way in outlives the words.
  const shorter = place === 'closed' ? [`${count}: /god-speed board`, short] : [short];
  return { whole: short + { right: ', at the right', panel: ', in the panel', closed: ': /god-speed board' }[place], shorter };
}

/** The fade into the pill, and its mirror out of it. */
const TRAIL_STILL = '  ░▒▓';
const TRAIL_SWEEP = [TRAIL_STILL, ' ░░▒▓', '░ ░▒▓', TRAIL_STILL];
export const CAP = '▓▒░';
const HEAD_CELLS = cells(TRAIL_STILL) + cells(TITLE) + cells(CAP);
/** The shortest reason worth a place in the outcome row, its `…` included. */
const REASON_MIN_CELLS = 8;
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

/** The note of the user's own lift, for ten minutes. */
function liftNote(s: GodSpeed, now: number): string | undefined {
  if (s.isOn || s.since === null || s.by === null || s.by === 'model') return undefined;
  return now - s.since >= LIFT_NOTE_MS ? undefined : `${endText(s)} ${agoText(s.since, now)}`;
}

/** The facts after the pill that fit `room`, in order, stopping at the first that does not; `isWhole` when all fit. */
function factsFit(wanted: Piece[], room: number): { facts: Piece[]; room: number; isWhole: boolean } {
  const facts: Piece[] = [];
  for (const fact of wanted) {
    const sep = facts.length === 0 ? ' ' : SEP;
    if (cells(sep + fact.text) > room) return { facts, room, isWhole: false };
    facts.push({ text: sep, tone: 'sep' }, fact);
    room -= cells(sep + fact.text);
  }
  return { facts, room, isWhole: true };
}

/** The model's outcome in the pill's shape: off, the status and when, the reason, the hint. */
function outcomeLayout(s: GodSpeed, since: number, width: number, view: BandView, open: readonly Piece[]): BandOutcome {
  const title = titlePieces(0, false);
  if (width < HEAD_CELLS) return { kind: 'outcome', trail: '', title, cap: false, facts: [] };
  const row = (facts: Piece[]): BandOutcome => ({ kind: 'outcome', trail: TRAIL_STILL, title, cap: true, facts });
  const statusTone: Tone = s.status === 'resolved' ? 'success' : s.status === 'blocked' ? 'error' : 'strong';
  const head = factsFit([...open, { text: 'off', tone: 'strong' }, { text: `${endText(s)} ${agoText(since, view.now)}`, tone: statusTone }], width - HEAD_CELLS);
  if (!head.isWhole) return row(head.facts);
  const facts = head.facts, reason = s.reason ?? '', reasonRoom = head.room - cells(SEP);
  const hint: Piece[] = [{ text: SEP, tone: 'sep' }, { text: OFF_HINT, tone: 'quiet' }];
  if (reason === '') return row(cells(SEP + OFF_HINT) <= head.room ? [...facts, ...hint] : facts);
  if (cells(reason) > reasonRoom) {
    if (reasonRoom < REASON_MIN_CELLS) return row(facts);
    return row([...facts, { text: SEP, tone: 'sep' }, { text: Array.from(reason).slice(0, reasonRoom - 1).join('') + '…', tone: 'plain' }]);
  }
  facts.push({ text: SEP, tone: 'sep' }, { text: reason, tone: 'plain' });
  return row(cells(SEP + OFF_HINT) <= reasonRoom - cells(reason) ? [...facts, ...hint] : facts);
}

/** The needs on a line of their own, cut only where not even the count fits. */
function needsLayout(whole: string, shorter: readonly string[], width: number): BandNeeds {
  const indent = width >= cells(`${NEEDS_DOT} ${whole}`) + OFF_INDENT ? OFF_INDENT : 0;
  const form = [whole, ...shorter].find((text) => cells(`${NEEDS_DOT} ${text}`) <= width) ?? shorter[shorter.length - 1]!;
  return { kind: 'needs', indent, text: `${NEEDS_DOT} ${form}` };
}

/** The row, or null where the band shows nothing for this state. */
export function bandLayout(s: GodSpeed, view: BandView): BandOn | BandOutcome | BandOff | BandNeeds | null {
  const width = Math.max(0, view.columns), needs = needsMention(s.needs.length, view.needsPlace);
  const isBand = view.mode !== 'never' && (s.isOn || outcomeShows(s));
  if (needs !== null && (!isBand || width < HEAD_CELLS + 1 + cells(needs.whole))) return needsLayout(needs.whole, needs.shorter, width);
  if (!isBand && view.mode !== 'always') return null;
  // The room the needs take of the row, and the fact they are: the way in outlives the lift button.
  const open: Piece[] = needs === null ? [] : [{ text: needs.whole, tone: 'strong' }];
  const held = open.reduce((n, piece) => n + 1 + cells(piece.text), 0);
  if (s.isOn) {
    const sweeping = view.isWorking && view.motion;
    const title = titlePieces(view.frame, sweeping);
    if (width < HEAD_CELLS) return { kind: 'on', trail: '', title, cap: false, facts: [], lift: false };
    const lift = width >= HEAD_CELLS + held + LIFT_CELLS;
    const { facts } = factsFit([
      ...open,
      { text: `on ${s.since === null ? '<1m' : durationText(s.since, view.now)}`, tone: 'strong' },
      { text: requestsText(s.requests), tone: 'plain' },
      { text: REMINDER, tone: 'quiet' },
    ], lift ? width - HEAD_CELLS - LIFT_CELLS : held);
    return { kind: 'on', trail: trailAt(view.frame, sweeping), title, cap: true, facts, lift };
  }
  if (outcomeShows(s) && s.since !== null) return outcomeLayout(s, s.since, width, view, open);
  const note = liftNote(s, view.now);
  const base = note === undefined ? OFF_TEXT : OFF_TEXT + SEP + note;
  const indent = width >= cells(OFF_TEXT) + OFF_INDENT ? OFF_INDENT : 0;
  const room = width - indent;
  if (cells(base + SEP + OFF_HINT) <= room) return { kind: 'off', indent, text: base + SEP + OFF_HINT };
  return { kind: 'off', indent, text: cells(base) <= room ? base : Array.from(base).slice(0, Math.max(0, room - 1)).join('') + '…' };
}
