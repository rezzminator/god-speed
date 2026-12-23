import { needText, toReviewText, waitingText } from './sticky';
import { agoText, durationText, endText, requestsText, type GodSpeed } from './switch';

// The band above the prompt, laid out as plain data: one row in every state, never wrapped. On, the facts drop right
// to left as the row narrows, then the lift button, then the trail and cap: the title always stays.
// The model's outcome keeps that pill until the user's next prompt, drawn even where the band otherwise hides off:
// its hint drops first, then the reason shortens, then the facts drop right to left.
// Off with nothing unread is one dim line: the hint drops first, then the note of the user's own lift shortens. A
// question still waiting is told there while no pane shows it, drawn even where the band otherwise hides off.

export type BandMode = 'always' | 'on' | 'never';
export type TitlePiece = { text: string; lit: boolean };
/** `success` and `error` colour the model's outcome: green for resolved, red for blocked. */
export type Tone = 'strong' | 'plain' | 'quiet' | 'sep' | 'success' | 'error';
/** `isPane`: a press on it opens the Sticky pane. */
export type Piece = { text: string; tone: Tone; isPane?: true };
export type BandOn = { kind: 'on'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[]; lift: boolean };
export type BandOutcome = { kind: 'outcome'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[] };
/** `text`: the off words, '' where the band hides off; `waiting`: what waits on the person unseen, '' for nothing, between its dim `lead` and `hint`. */
export type BandOff = { kind: 'off'; indent: number; text: string; lead: string; waiting: string; hint: string };
/** `needing`, `toReview`: what waits on the person (`waitingOf`); `isPaneShown`: the Sticky pane is on screen. */
export type BandView = { columns: number; now: number; frame: number; isWorking: boolean; motion: boolean; mode: BandMode; needing: number; toReview: number; isPaneShown: boolean };

export const TITLE = ' ↯ GOD SPEED ';
export const LIFT_LABEL = 'lift';
export const REMINDER = 'decides every fork, never asks';
export const OFF_TEXT = '○ god speed off';
export const OFF_HINT = 'type god speed or /god-speed on';
/** Beside what waits on the person, where the band hides off: whose it is, and that a press shows it. */
export const WAITING_LEAD = '↯ god speed · ';
export const WAITING_HINT = ' · press to open';
/** How long the off row names the user's own lift. */
export const LIFT_NOTE_MS = 10 * 60_000;
const SEP = ' · ';
/** The lit stretch of the sweep, in characters. */
const SWEEP = 3;

/** Terminal cells: ⚡ takes two. */
export function cells(text: string): number {
  return Array.from(text).reduce((n, ch) => n + (ch === '⚡' ? 2 : 1), 0);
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

/** What waits on the person, each a press on the pane. */
function waitingFacts(view: BandView): Piece[] {
  return [
    ...(view.needing > 0 ? [{ text: needText(view.needing), tone: 'strong' as const, isPane: true as const }] : []),
    ...(view.toReview > 0 ? [{ text: toReviewText(view.toReview), tone: 'strong' as const, isPane: true as const }] : []),
  ];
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

/** The model's outcome in the pill's shape: off, the status and when, what waits on the person, the reason, the hint. */
function outcomeLayout(s: GodSpeed, since: number, width: number, view: BandView): BandOutcome {
  const title = titlePieces(0, false);
  if (width < HEAD_CELLS) return { kind: 'outcome', trail: '', title, cap: false, facts: [] };
  const row = (facts: Piece[]): BandOutcome => ({ kind: 'outcome', trail: TRAIL_STILL, title, cap: true, facts });
  const statusTone: Tone = s.status === 'resolved' ? 'success' : s.status === 'blocked' ? 'error' : 'strong';
  const head = factsFit([{ text: 'off', tone: 'strong' }, { text: `${endText(s)} ${agoText(since, view.now)}`, tone: statusTone }, ...waitingFacts(view)], width - HEAD_CELLS);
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

/** The row, or null where the band shows nothing for this state. */
export function bandLayout(s: GodSpeed, view: BandView): BandOn | BandOutcome | BandOff | null {
  const waiting = s.isOn || view.needing + view.toReview === 0 || view.isPaneShown ? '' : waitingText(view);
  if (view.mode === 'never' || (view.mode === 'on' && !s.isOn && !outcomeShows(s) && waiting === '')) return null;
  const width = Math.max(0, view.columns);
  if (s.isOn) {
    const sweeping = view.isWorking && view.motion;
    const title = titlePieces(view.frame, sweeping);
    if (width < HEAD_CELLS) return { kind: 'on', trail: '', title, cap: false, facts: [], lift: false };
    const lift = width >= HEAD_CELLS + LIFT_CELLS;
    const { facts } = factsFit([
      { text: `on ${s.since === null ? '<1m' : durationText(s.since, view.now)}`, tone: 'strong' },
      ...waitingFacts(view),
      { text: requestsText(s.requests), tone: 'plain' },
      { text: REMINDER, tone: 'quiet' },
    ], lift ? width - HEAD_CELLS - LIFT_CELLS : 0);
    return { kind: 'on', trail: trailAt(view.frame, sweeping), title, cap: true, facts, lift };
  }
  if (outcomeShows(s) && s.since !== null) return outcomeLayout(s, s.since, width, view);
  if (view.mode === 'on') {
    const room = width - OFF_INDENT - cells(waiting), lead = cells(WAITING_LEAD) <= room ? WAITING_LEAD : '';
    return { kind: 'off', indent: OFF_INDENT, text: '', lead, waiting, hint: cells(lead + WAITING_HINT) <= room ? WAITING_HINT : '' };
  }
  const note = liftNote(s, view.now);
  const base = note === undefined ? OFF_TEXT : OFF_TEXT + SEP + note;
  const indent = width >= cells(OFF_TEXT) + OFF_INDENT ? OFF_INDENT : 0;
  const lead = waiting === '' ? '' : SEP, room = width - indent - cells(lead + waiting);
  if (cells(base + SEP + OFF_HINT) <= room) return { kind: 'off', indent, text: base + SEP + OFF_HINT, lead, waiting, hint: '' };
  return { kind: 'off', indent, text: cells(base) <= room ? base : Array.from(base).slice(0, Math.max(0, room - 1)).join('') + '…', lead, waiting, hint: '' };
}
