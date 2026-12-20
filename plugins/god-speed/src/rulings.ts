// The rulings log: every fork the model settled alone under god speed, and the user's later verdict on each, one JSON
// line an entry in an append-only file per session beside the state file. Every rule is here; the adapter reads the
// file, appends each line this module words and draws the log in the Sticky pane.

import { cells } from './band';
import { field, length, stickyCountText, stickyHeading, stickyIdText, type GodSpeedSticky } from './sticky';
import { NAME_MAX, NAME_WORDS, OUTCOME_MAX, QUESTION_MAX, RULING_MAX, TOOL_TEXT, VERDICTS } from './tools';

export type RulingVerdict = 'kept' | 'flipped';
export type RulingState = 'live' | RulingVerdict;
/** One ruling as the log stands: `at` ISO, `sticky` the item it was pinned with, `state` after the user's verdicts. */
export type Ruling = { id: number; at: string; name: string; text: string; sticky?: number; state: RulingState; outcome?: string };
/** The log read from its file: rulings oldest first, the id the next one takes, the lines that did not parse. */
export type RulingsLog = { rulings: Ruling[]; next: number; skipped: number };

export const RULINGS_EMPTY: RulingsLog = { rulings: [], next: 1, skipped: 0 };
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
    if (e.kind === 'ruling' && isId(e.id) && isText(e.at) && isText(e.text) && (e.sticky === undefined || isId(e.sticky)) && !rulings.some((r) => r.id === e.id)) {
      rulings.push({ id: e.id, at: e.at, name: isText(e.name) ? e.name : e.text.trim().split(/\s+/).slice(0, NAME_WORDS).join(' '), text: e.text, ...(e.sticky === undefined ? {} : { sticky: e.sticky as number }), state: 'live' });
      continue;
    }
    const target = e.kind === 'answer' && isText(e.at) && (VERDICTS as readonly unknown[]).includes(e.verdict) && isText(e.outcome) ? rulings.find((r) => r.id === e.ruling) : undefined;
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
export function rulingLogged(log: RulingsLog, entry: { name: string; text: string; sticky?: number; now: number }): Logged & { id: number } {
  const id = log.next, at = new Date(entry.now).toISOString();
  const line = JSON.stringify({ at, id, kind: 'ruling', name: entry.name, text: entry.text, ...(entry.sticky === undefined ? {} : { sticky: entry.sticky }) }) + '\n';
  const ruling: Ruling = { id, at, name: entry.name, text: entry.text, ...(entry.sticky === undefined ? {} : { sticky: entry.sticky }), state: 'live' };
  const next = { ...log, rulings: [...log.rulings, ruling], next: id + 1 };
  return { id, text: TOOL_TEXT.rulingLogged(rulingIdText(id), rulingsCountText(next)), line, next };
}

/** A `god_speed_ruling` call, trimmed, its question '' when absent; a sub-agent, an off switch and a bad field are refused. */
export function rulingCheck(call: { agentId?: string; isOn: boolean; name: unknown; text: unknown; question?: unknown }): { deny: string } | { name: string; text: string; question: string } {
  if (call.agentId !== undefined) return { deny: TOOL_TEXT.rulingSubAgent };
  if (!call.isOn) return { deny: TOOL_TEXT.rulingOff };
  const text = field(call.text), name = field(call.name), question = field(call.question);
  if (text === '') return { deny: TOOL_TEXT.rulingNoText };
  if (name === '') return { deny: TOOL_TEXT.rulingNoName };
  if (name.split(/\s+/).length > NAME_WORDS) return { deny: TOOL_TEXT.over('name', NAME_WORDS, 'words') };
  if (length(name) > NAME_MAX) return { deny: TOOL_TEXT.over('name', NAME_MAX, 'characters') };
  if (length(text) > RULING_MAX) return { deny: TOOL_TEXT.over('text', RULING_MAX, 'characters') };
  if (length(question) > QUESTION_MAX) return { deny: TOOL_TEXT.over('question', QUESTION_MAX, 'characters') };
  return { name, text, question };
}

/** The answer to a ruling logged with its question pinned as `item`, `pinned` items on the sticky after it. */
export function rulingPinnedText(logged: { id: number }, item: number, pinned: number): string {
  return TOOL_TEXT.rulingPinned(rulingIdText(logged.id), stickyIdText(item), stickyCountText(pinned));
}

/** The answer entry for a sticky item taken off with a verdict; null when no live ruling was pinned with that item. */
export function rulingAnswered(log: RulingsLog, call: { sticky: number; verdict: RulingVerdict; outcome: string; now: number }): Logged | null {
  const target = log.rulings.find((r) => r.sticky === call.sticky && r.state === 'live');
  if (target === undefined) return null;
  const outcome = Array.from(call.outcome.trim()).slice(0, OUTCOME_MAX).join('');
  const line = JSON.stringify({ at: new Date(call.now).toISOString(), kind: 'answer', ruling: target.id, verdict: call.verdict, outcome }) + '\n';
  const next = { ...log, rulings: log.rulings.map((r) => (r === target ? { ...r, state: call.verdict, outcome } : r)) };
  return { text: TOOL_TEXT.answerVerdict(rulingIdText(target.id), call.verdict), line, next };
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
  return [['Rulings you took for the user that still stand; each holds until the user reverses it:', ...live.map((r) => `- ${rulingIdText(r.id)} ${r.name}: ${r.text}`)].join('\n')];
}

/**
 * What `god_speed_off` lists at the end of the work: each ruling logged since god speed went on (`since`), then each
 * item still pinned whose ruling is not among them, one line each. `count` is the rulings of the run: those logged, plus
 * each item pinned with a ruling in the run whose log line failed, so a ruling the log lost never reads as none decided.
 */
export function rulingsEndLines(log: RulingsLog, sticky: GodSpeedSticky, since: number | null): { count: number; lines: string[] } {
  const run = log.rulings.filter((r) => since === null || Date.parse(r.at) >= since);
  const pinnedWith = (r: Ruling) => (r.state === 'live' && r.sticky !== undefined ? sticky.items.find((item) => item.id === r.sticky) : undefined);
  const lines = run.map((r) => {
    const item = pinnedWith(r);
    return TOOL_TEXT.offRuling(rulingIdText(r.id), r.name, r.text, item === undefined ? undefined : { item: stickyIdText(item.id), question: item.text });
  });
  const shown = new Set(run.map(pinnedWith).filter((item) => item !== undefined).map((item) => item.id));
  const logged = new Set(run.map((r) => r.sticky).filter((id) => id !== undefined));
  let unlogged = 0;
  for (const item of sticky.items) {
    if (!shown.has(item.id)) lines.push(TOOL_TEXT.offPinned(stickyHeading(item), item.text, item.ruling));
    if (item.ruling !== undefined && !logged.has(item.id) && (since === null || item.at >= since)) unlogged += 1;
  }
  return { count: run.length + unlogged, lines };
}

// ---- the pane: "Needs you" above "Rulings", laid out as plain data -------------------------------------------------

export type PaneRuling = { key: string; head: string; text: string; state: RulingState };
export type PaneLayout = { rulings: PaneRuling[]; older: number };

const STATE_TEXT: Record<RulingState, string> = { live: '', kept: 'kept', flipped: 'flipped by you' };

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
    head: clip(`${rulingIdText(r.id)}${r.state === 'live' ? '' : ` ${STATE_TEXT[r.state]}`} · ${r.name}`, columns),
    text: clip(`  ${r.text}`, columns),
    state: r.state,
  }));
  return { rulings, older: newest.length - rulings.length };
}
