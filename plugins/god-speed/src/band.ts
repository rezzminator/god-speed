import type { Need } from './needs';
import { agoText, durationText, endText, requestsText, type GodSpeed } from './switch';

// The band above the prompt, laid out as plain data: one row in every state, never wrapped. On, the facts drop right
// to left as the row narrows, then the lift button, then the trail and cap: the title always stays.
// The model's outcome keeps that pill until the user's next prompt, drawn even where the band otherwise hides off:
// its hint drops first, then the reason shortens, then the facts drop right to left.
// Off with nothing unread is one dim line: the hint drops first, then the note of the user's own lift
// shortens.

export type BandMode = 'always' | 'on' | 'never';
export type TitlePiece = { text: string; lit: boolean };
/** `success` and `error` colour the model's outcome: green for resolved, red for blocked. */
export type Tone = 'strong' | 'plain' | 'quiet' | 'sep' | 'success' | 'error';
export type Piece = { text: string; tone: Tone };
export type BandOn = { kind: 'on'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[]; lift: boolean };
export type BandOutcome = { kind: 'outcome'; trail: string; title: TitlePiece[]; cap: boolean; facts: Piece[] };
export type BandOff = { kind: 'off'; indent: number; text: string };
export type BandView = { columns: number; now: number; frame: number; isWorking: boolean; motion: boolean; mode: BandMode };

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

/** Emoji (⚡ too) and East Asian wide characters. */
const WIDE = /[\p{Emoji_Presentation}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u;

/** Terminal cells: a wide character takes two. */
export function cells(text: string): number {
  return Array.from(text).reduce((n, ch) => n + (WIDE.test(ch) ? 2 : 1), 0);
}

// The block of what only the user can give, over the band: a title with the count, then each need in full with what the
// work goes on with after it. Wrapped here, never cut, and every row padded to the width so the fill is one block.
// It reads no band option: it draws while the list is not empty.

export type NeedPiece = { text: string; tone: 'need' | 'meanwhile' };
export const NEEDS_TITLE = 'NEEDS YOU';

/** `parts` word by word in rows of `width` cells, the first after `head`, the rest after `indent`; a longer word splits. */
function wrapped(parts: readonly NeedPiece[], head: string, indent: string, width: number): NeedPiece[][] {
  const lead = width > cells(head) + 1 ? head : '';
  const rest = lead === '' ? '' : indent;
  const rows: NeedPiece[][] = [];
  let row: NeedPiece[] = [{ text: lead, tone: 'need' }], used = cells(lead), words = 0;
  const add = (text: string, tone: NeedPiece['tone']): void => {
    const last = row[row.length - 1]!;
    if (last.tone === tone) last.text += text;
    else row.push({ text, tone });
    used += cells(text);
  };
  const close = (): void => {
    if (used < width) add(' '.repeat(width - used), 'need');
    rows.push(row.filter((piece) => piece.text !== ''));
  };
  const turn = (): void => {
    close();
    row = [{ text: rest, tone: 'need' }];
    used = cells(rest);
    words = 0;
  };
  for (const part of parts) {
    for (let word of part.text.split(' ').filter((each) => each !== '')) {
      if (words > 0 && used + 1 + cells(word) > width) turn();
      const gap = words > 0 ? ' ' : '';
      while (used + cells(gap + word) > width) {
        const chars = Array.from(word);
        let fits = 1;
        while (fits < chars.length && used + cells(chars.slice(0, fits + 1).join('')) <= width) fits += 1;
        add(chars.slice(0, fits).join(''), part.tone);
        words += 1;
        word = chars.slice(fits).join('');
        if (word === '') break;
        turn();
      }
      if (word === '') continue;
      // The space before a word stays in the tone before it.
      if (words > 0) add(' ', row[row.length - 1]!.tone);
      add(word, part.tone);
      words += 1;
    }
  }
  close();
  return rows;
}

/** The block's rows, or null with nothing needed. */
export function needsLayout(needs: readonly Need[], columns: number): NeedPiece[][] | null {
  if (needs.length === 0) return null;
  const width = Math.max(1, columns);
  return [
    ...wrapped([{ text: `${NEEDS_TITLE} (${needs.length})`, tone: 'need' }], ' ', ' ', width),
    ...needs.flatMap(({ need, meanwhile }) => wrapped([{ text: need, tone: 'need' }, ...(meanwhile === undefined ? [] : [{ text: `—\u00a0meanwhile: ${meanwhile}`, tone: 'meanwhile' as const }])], ' • ', '   ', width)),
  ];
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
function outcomeLayout(s: GodSpeed, since: number, width: number, view: BandView): BandOutcome {
  const title = titlePieces(0, false);
  if (width < HEAD_CELLS) return { kind: 'outcome', trail: '', title, cap: false, facts: [] };
  const row = (facts: Piece[]): BandOutcome => ({ kind: 'outcome', trail: TRAIL_STILL, title, cap: true, facts });
  const statusTone: Tone = s.status === 'resolved' ? 'success' : s.status === 'blocked' ? 'error' : 'strong';
  const head = factsFit([{ text: 'off', tone: 'strong' }, { text: `${endText(s)} ${agoText(since, view.now)}`, tone: statusTone }], width - HEAD_CELLS);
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
  if (view.mode === 'never' || (view.mode === 'on' && !s.isOn && !outcomeShows(s))) return null;
  const width = Math.max(0, view.columns);
  if (s.isOn) {
    const sweeping = view.isWorking && view.motion;
    const title = titlePieces(view.frame, sweeping);
    if (width < HEAD_CELLS) return { kind: 'on', trail: '', title, cap: false, facts: [], lift: false };
    const lift = width >= HEAD_CELLS + LIFT_CELLS;
    const { facts } = factsFit([
      { text: `on ${s.since === null ? '<1m' : durationText(s.since, view.now)}`, tone: 'strong' },
      { text: requestsText(s.requests), tone: 'plain' },
      { text: REMINDER, tone: 'quiet' },
    ], lift ? width - HEAD_CELLS - LIFT_CELLS : 0);
    return { kind: 'on', trail: trailAt(view.frame, sweeping), title, cap: true, facts, lift };
  }
  if (outcomeShows(s) && s.since !== null) return outcomeLayout(s, s.since, width, view);
  const note = liftNote(s, view.now);
  const base = note === undefined ? OFF_TEXT : OFF_TEXT + SEP + note;
  const indent = width >= cells(OFF_TEXT) + OFF_INDENT ? OFF_INDENT : 0;
  const room = width - indent;
  if (cells(base + SEP + OFF_HINT) <= room) return { kind: 'off', indent, text: base + SEP + OFF_HINT };
  return { kind: 'off', indent, text: cells(base) <= room ? base : Array.from(base).slice(0, Math.max(0, room - 1)).join('') + '…' };
}
