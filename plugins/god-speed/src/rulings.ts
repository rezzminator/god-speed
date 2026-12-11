// The rulings log: every fork the model settled alone under god speed, and the user's later verdict on each, one JSON
// line an entry in an append-only file per session beside the state file. Every rule is here; the adapter reads the
// file, appends each line this module words and draws the log in the Sticky pane.

import { cells } from './band';
import { field, length, OUTCOME_MAX, RULING_MAX, stickyIdText, VERDICTS, type GodSpeedSticky } from './sticky';

export type RulingVerdict = 'kept' | 'flipped';
export type RulingState = 'live' | RulingVerdict;
/** One ruling as the log stands: `at` ISO, `sticky` the item it was pinned with, `state` after the user's verdicts. */
export type Ruling = { id: number; at: string; text: string; flip: string; sticky?: number; state: RulingState; outcome?: string };
/** The log read from its file: rulings oldest first, the id the next one takes, the lines that did not parse. */
export type RulingsLog = { rulings: Ruling[]; next: number; skipped: number };

export const RULINGS_EMPTY: RulingsLog = { rulings: [], next: 1, skipped: 0 };
export const FLIP_MAX = 200;
const RULINGS_NAME = 'rulings.jsonl';

/** The log's base path: `rulings.jsonl` in the state file's folder, the default's when the state file is off (''). */
export function rulingsFileBase(stateFile: string, defaultStateFile: string): string {
  const base = stateFile === '' ? defaultStateFile : stateFile;
  return base.slice(0, base.lastIndexOf('/') + 1) + RULINGS_NAME;
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1;

/** The file's text as the log: a line that is not an entry, or answers no ruling, is skipped and counted, never fatal. */
export function rulingsParse(text: string): RulingsLog {
  const rulings: Ruling[] = [];
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let e: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
      e = parsed as Record<string, unknown>;
    } catch { skipped += 1; continue; }
    if (e.kind === 'ruling' && isId(e.id) && isText(e.at) && isText(e.text) && isText(e.flip) && (e.sticky === undefined || isId(e.sticky)) && !rulings.some((r) => r.id === e.id)) {
      rulings.push({ id: e.id, at: e.at, text: e.text, flip: e.flip, ...(e.sticky === undefined ? {} : { sticky: e.sticky as number }), state: 'live' });
      continue;
    }
    const target = e.kind === 'answer' && isText(e.at) && VERDICTS.includes(e.verdict) && isText(e.outcome) ? rulings.find((r) => r.id === e.ruling) : undefined;
    if (target === undefined) { skipped += 1; continue; }
    target.state = e.verdict as RulingVerdict;
    target.outcome = e.outcome as string;
  }
  return { rulings, next: rulings.reduce((n, r) => Math.max(n, r.id + 1), 1), skipped };
}

/** The file after one more line; a torn last line is closed first, so it stays one skipped line and nothing merges into it. */
export function rulingsFileText(before: string, line: string): string {
  return before === '' || before.endsWith('\n') ? before + line : `${before}\n${line}`;
}

export function rulingIdText(id: number): string {
  return `R${id}`;
}

/** `5 rulings (3 live)`. */
export function rulingsCountText(log: RulingsLog): string {
  const n = log.rulings.length;
  return `${n} ruling${n === 1 ? '' : 's'} (${log.rulings.filter((r) => r.state === 'live').length} live)`;
}

type Logged = { text: string; line: string; next: RulingsLog };

/** One ruling entry and the log after it; the caller validated the fields. */
export function rulingLogged(log: RulingsLog, entry: { text: string; flip: string; sticky?: number; now: number }): Logged & { id: number } {
  const id = log.next, at = new Date(entry.now).toISOString();
  const line = JSON.stringify({ at, id, kind: 'ruling', text: entry.text, flip: entry.flip, ...(entry.sticky === undefined ? {} : { sticky: entry.sticky }) }) + '\n';
  const ruling: Ruling = { id, at, text: entry.text, flip: entry.flip, ...(entry.sticky === undefined ? {} : { sticky: entry.sticky }), state: 'live' };
  const next = { ...log, rulings: [...log.rulings, ruling], next: id + 1 };
  return { id, text: `Logged ${rulingIdText(id)}; ${rulingsCountText(next)}.`, line, next };
}

/** The flip a ruling pinned with a sticky item carries: the user's answer to that item. */
export function rulingStickyFlip(stickyId: number): string {
  return `answer ${stickyIdText(stickyId)} on the sticky`;
}

/** `god_speed_ruling_add`: logs one fork the model settled alone while god speed is on; the sticky's guards apply. */
export function rulingAdd(log: RulingsLog, call: { agentId?: string; isOn: boolean; text: unknown; flip: unknown; now: number }): { deny: string } | Logged {
  if (call.agentId !== undefined) return { deny: 'Only the main chat logs rulings; return the ruling to your parent instead.' };
  if (!call.isOn) return { deny: 'God speed is off: put the decision in your reply instead of logging it.' };
  const text = field(call.text), flip = field(call.flip);
  if (text === '') return { deny: 'god_speed_ruling_add needs text: the ruling in one sentence.' };
  if (flip === '') return { deny: 'god_speed_ruling_add needs flip: what the user says to reverse it.' };
  if (length(text) > RULING_MAX) return { deny: `text is over ${RULING_MAX} characters; shorten it.` };
  if (length(flip) > FLIP_MAX) return { deny: `flip is over ${FLIP_MAX} characters; shorten it.` };
  return rulingLogged(log, { text, flip, now: call.now });
}

/** The answer entry for a sticky item taken off with a verdict; null when no live ruling was pinned with that item. */
export function rulingAnswered(log: RulingsLog, call: { sticky: number; verdict: RulingVerdict; outcome: string; now: number }): Logged | null {
  const target = log.rulings.find((r) => r.sticky === call.sticky && r.state === 'live');
  if (target === undefined) return null;
  const outcome = Array.from(call.outcome.trim()).slice(0, OUTCOME_MAX).join('');
  const line = JSON.stringify({ at: new Date(call.now).toISOString(), kind: 'answer', ruling: target.id, verdict: call.verdict, outcome }) + '\n';
  const next = { ...log, rulings: log.rulings.map((r) => (r === target ? { ...r, state: call.verdict, outcome } : r)) };
  return { text: `${rulingIdText(target.id)} ${call.verdict === 'kept' ? 'kept' : 'flipped by the user'}.`, line, next };
}

/**
 * The rulings listed on their own, oldest first: a live ruling pinned with an item still on the sticky is shown with
 * that item instead, so it is listed once; it joins the list once answered, or once its item is gone.
 */
export function rulingsListed(log: RulingsLog, sticky: GodSpeedSticky): Ruling[] {
  return log.rulings.filter((r) => r.state !== 'live' || r.sticky === undefined || !sticky.items.some((item) => item.id === r.sticky));
}

/** What the model is told after a compaction: the listed rulings still live, so it keeps to them; none when there are none. */
export function rulingLines(log: RulingsLog, sticky: GodSpeedSticky): string[] {
  const live = rulingsListed(log, sticky).filter((r) => r.state === 'live');
  if (live.length === 0) return [];
  return [['Rulings you took for the user that still stand; each holds until the user flips it:', ...live.map((r) => `- ${rulingIdText(r.id)}: ${r.text} (flip: ${r.flip})`)].join('\n')];
}

// ---- the pane: "Needs you" above "Rulings", laid out as plain data -------------------------------------------------

export type PaneRuling = { key: string; head: string; flip: string; state: RulingState };
export type PaneLayout = { rulings: PaneRuling[]; older: number };

const STATE_TEXT: Record<RulingState, string> = { live: 'live', kept: 'kept', flipped: 'flipped by you' };

/** `text` cut to `columns` cells, an ellipsis marking the cut. */
export function clip(text: string, columns: number): string {
  if (cells(text) <= columns) return text;
  let out = '';
  for (const ch of Array.from(text)) {
    if (cells(out + ch) > columns - 1) break;
    out += ch;
  }
  return `${out}…`;
}

const rowsOf = (text: string, columns: number): number => Math.max(1, Math.ceil(cells(text) / Math.max(1, columns)));

/** The older-rulings line, which keeps the file's whole path. */
export function paneOlderText(older: number, path: string): string {
  return `+${older} older — ${path}`;
}

/**
 * The rulings section, the listed rulings newest first, two rows a ruling cut to the width: as many as fit under the sticky's items in
 * `rows`, at least the newest, and the count left out (shown with the file's path).
 */
export function paneLayout(sticky: GodSpeedSticky, log: RulingsLog, view: { columns: number; rows: number; path: string }): PaneLayout {
  const columns = Math.max(2, view.columns);
  const needs = sticky.items.length === 0 ? 1 : sticky.items.reduce((n, item) => n + 1 + rowsOf(item.text, columns) + (item.ruling === undefined ? 0 : rowsOf(item.ruling, columns)), sticky.items.length - 1);
  const room = view.rows - (1 + needs) - 2;
  const newest = rulingsListed(log, sticky).reverse();
  const fit = 2 * newest.length <= room ? newest.length : Math.max(1, Math.floor((room - rowsOf(paneOlderText(newest.length, view.path), columns)) / 2));
  const rulings = newest.slice(0, fit).map((r) => ({
    key: rulingIdText(r.id),
    head: clip(`${r.at.slice(11, 16)}Z ${rulingIdText(r.id)} ${STATE_TEXT[r.state]} · ${r.text}`, columns),
    flip: clip(`  flip: ${r.flip}`, columns),
    state: r.state,
  }));
  return { rulings, older: newest.length - rulings.length };
}
