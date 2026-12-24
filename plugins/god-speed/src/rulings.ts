// The rulings log: every fork the model settled for the user, god speed on or off, and the user's later verdict on each, one JSON
// line an entry in an append-only file per session beside the state file. Every rule is here; the adapter reads the
// file and appends each line this module words; `pane` draws the log in the Sticky pane.

import { field, length, stickyCountText, stickyHeading, stickyIdText, type GodSpeedSticky, type GodSpeedStickyItem } from './sticky';
import { ASKED_MAX, DID_MAX, KINDS, NAME_MAX, NAME_WORDS, OUTCOME_MAX, QUESTION_MAX, REVERSALS, TOOL_TEXT, UNDO_MAX, VERDICTS } from './tools';

export type RulingVerdict = 'kept' | 'flipped';
export type RulingState = 'live' | RulingVerdict;
export type RulingKind = (typeof KINDS)[number];
export type RulingReversal = (typeof REVERSALS)[number];
/**
 * One ruling as the log stands: `at` ISO, `sticky` the item it was pinned with, `state` after the user's verdicts. A legacy
 * entry (written when a ruling was one sentence) has no `kind`, `asked` or `undo`: its sentence is `did`, its reversal `step`.
 */
export type Ruling = { id: number; at: string; name: string; kind?: RulingKind; asked?: string; did: string; undo?: string; reversal: RulingReversal; sticky?: number; state: RulingState; outcome?: string };
/** Ruling ids and pinned-question ids, as a `reset` or `told` line names them. */
export type Cleared = { rulings: number[]; items: number[] };
/** What the user's presses on Reset took off the board, and what of it no prompt has told the model yet. */
export type Reset = { rulings: Ruling[]; items: number[]; untold: Cleared };
/** The log read from its file: rulings oldest first, the id the next one takes, the lines that did not parse, `reset` once the user cleared the board. */
export type RulingsLog = { rulings: Ruling[]; next: number; skipped: number; reset?: Reset };

export const RULINGS_EMPTY: RulingsLog = { rulings: [], next: 1, skipped: 0 };
const RULINGS_NAME = 'rulings.jsonl';
/** How many of a question's words name it where no decision does. */
const ANSWER_WORDS = 6;

/** The log's base path: `rulings.jsonl` in the state file's folder, the default's when the state file is off (''). */
export function rulingsFileBase(stateFile: string, defaultStateFile: string): string {
  const base = stateFile === '' ? defaultStateFile : stateFile;
  return base.slice(0, base.lastIndexOf('/') + 1) + RULINGS_NAME;
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1;
const isKind = (v: unknown): v is RulingKind => (KINDS as readonly unknown[]).includes(v);
const isReversal = (v: unknown): v is RulingReversal => (REVERSALS as readonly unknown[]).includes(v);
const isIds = (v: unknown): v is number[] => Array.isArray(v) && v.every(isId);
const nameOf = (name: unknown, did: string): string => (isText(name) ? name : did.trim().split(/\s+/).slice(0, NAME_WORDS).join(' '));

/** The file's text as the log: a line that is not an entry, or answers no ruling, is skipped and counted, never fatal. */
export function rulingsParse(text: string): RulingsLog {
  let rulings: Ruling[] = [];
  let reset: Reset | undefined;
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let e: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
      e = parsed as Record<string, unknown>;
    } catch { skipped += 1; continue; }
    const sticky = e.sticky === undefined ? {} : { sticky: e.sticky as number };
    // The shape decides, never `kind` alone: a new entry carries all five fields, a legacy one `text`, an answer `verdict`.
    const fresh = isKind(e.kind) && isText(e.asked) && isText(e.did) && isText(e.undo) && isReversal(e.reversal);
    const legacy = e.kind === 'ruling' && isText(e.text);
    if ((fresh || legacy) && isId(e.id) && isText(e.at) && (e.sticky === undefined || isId(e.sticky)) && ![...rulings, ...(reset?.rulings ?? [])].some((r) => r.id === e.id)) {
      rulings.push(fresh
        ? { id: e.id, at: e.at, name: nameOf(e.name, e.did as string), kind: e.kind as RulingKind, asked: e.asked as string, did: e.did as string, undo: e.undo as string, reversal: e.reversal as RulingReversal, ...sticky, state: 'live' }
        : { id: e.id, at: e.at, name: nameOf(e.name, e.text as string), did: e.text as string, reversal: 'step', ...sticky, state: 'live' });
      continue;
    }
    if ((e.kind === 'reset' || e.kind === 'told') && isText(e.at) && isIds(e.rulings) && isIds(e.items)) {
      const ids = e.rulings, items = e.items;
      reset ??= { rulings: [], items: [], untold: { rulings: [], items: [] } };
      if (e.kind === 'reset') {
        const gone = rulings.filter((r) => ids.includes(r.id));
        rulings = rulings.filter((r) => !ids.includes(r.id));
        reset = { rulings: [...reset.rulings, ...gone], items: [...reset.items, ...items], untold: { rulings: [...reset.untold.rulings, ...gone.map((r) => r.id)], items: [...reset.untold.items, ...items] } };
      } else reset.untold = { rulings: reset.untold.rulings.filter((id) => !ids.includes(id)), items: reset.untold.items.filter((id) => !items.includes(id)) };
      continue;
    }
    const target = e.kind === 'answer' && isText(e.at) && (VERDICTS as readonly unknown[]).includes(e.verdict) && isText(e.outcome) ? rulings.find((r) => r.id === e.ruling) : undefined;
    if (target === undefined) { skipped += 1; continue; }
    target.state = e.verdict as RulingVerdict;
    target.outcome = e.outcome as string;
  }
  const next = [...rulings, ...(reset?.rulings ?? [])].reduce((n, r) => Math.max(n, r.id + 1), 1);
  return { rulings, next, skipped, ...(reset === undefined ? {} : { reset }) };
}

/** The file after one more line; a torn last line is closed first, so it stays one skipped line and nothing merges into it. */
export function rulingsFileText(before: string, line: string): string {
  return before === '' || before.endsWith('\n') ? before + line : `${before}\n${line}`;
}

/**
 * The user's press on Reset: one line taking every ruling and the pinned questions `items` off the board, the file still
 * only appended to; null when there is nothing to clear. The numbers go on: a cleared id is never taken again.
 */
export function rulingsReset(log: RulingsLog, items: readonly number[], now: number): { line: string; next: RulingsLog; cleared: Cleared } | null {
  if (log.rulings.length === 0 && items.length === 0) return null;
  const cleared: Cleared = { rulings: log.rulings.map((r) => r.id).sort((a, b) => a - b), items: [...items] };
  const line = JSON.stringify({ at: new Date(now).toISOString(), kind: 'reset', ...cleared }) + '\n';
  const before = log.reset ?? { rulings: [], items: [], untold: { rulings: [], items: [] } };
  const reset: Reset = { rulings: [...before.rulings, ...log.rulings], items: [...before.items, ...items], untold: { rulings: [...before.untold.rulings, ...log.rulings.map((r) => r.id)], items: [...before.untold.items, ...items] } };
  return { line, next: { ...log, rulings: [], reset }, cleared };
}

/** The note a prompt owes the model for the resets not yet told, less what `onItsWay` in a queued prompt carries; null for none. */
export function resetNote(log: RulingsLog, onItsWay?: Cleared): { note: string; told: Cleared } | null {
  if (log.reset === undefined) return null;
  const { untold } = log.reset;
  const rulings = untold.rulings.filter((id) => !onItsWay?.rulings.includes(id)), items = untold.items.filter((id) => !onItsWay?.items.includes(id));
  if (rulings.length === 0 && items.length === 0) return null;
  return { note: TOOL_TEXT.reset(rulings.map(rulingIdText), items.map(stickyIdText)), told: { rulings, items } };
}

/** The line saying the model was told of `told`, so no later prompt says it again, a reload between included. */
export function rulingsTold(log: RulingsLog, told: Cleared, now: number): { line: string; next: RulingsLog } {
  const line = JSON.stringify({ at: new Date(now).toISOString(), kind: 'told', ...told }) + '\n';
  if (log.reset === undefined) return { line, next: log };
  const untold = { rulings: log.reset.untold.rulings.filter((id) => !told.rulings.includes(id)), items: log.reset.untold.items.filter((id) => !told.items.includes(id)) };
  return { line, next: { ...log, reset: { ...log.reset, untold } } };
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
export function rulingLogged(log: RulingsLog, entry: { name: string; kind: RulingKind; asked: string; did: string; undo: string; reversal: RulingReversal; sticky?: number; now: number }): Logged & { id: number } {
  const id = log.next, at = new Date(entry.now).toISOString();
  const sticky = entry.sticky === undefined ? {} : { sticky: entry.sticky };
  const line = JSON.stringify({ at, id, kind: entry.kind, name: entry.name, asked: entry.asked, did: entry.did, undo: entry.undo, reversal: entry.reversal, ...sticky }) + '\n';
  const ruling: Ruling = { id, at, name: entry.name, kind: entry.kind, asked: entry.asked, did: entry.did, undo: entry.undo, reversal: entry.reversal, ...sticky, state: 'live' };
  const next = { ...log, rulings: [...log.rulings, ruling], next: id + 1 };
  return { id, text: TOOL_TEXT.rulingLogged(rulingIdText(id), rulingsCountText(next)), line, next };
}

export type RulingFields = { name: string; kind: RulingKind; asked: string; did: string; undo: string; reversal: RulingReversal; question: string };

/** A `god_speed_ruling` call, trimmed, its question '' when absent; a sub-agent and a bad field are refused. */
export function rulingCheck(call: { agentId?: string; kind: unknown; name: unknown; asked: unknown; did: unknown; undo: unknown; reversal: unknown; question?: unknown }): { deny: string } | RulingFields {
  if (call.agentId !== undefined) return { deny: TOOL_TEXT.rulingSubAgent };
  const kind = field(call.kind), name = field(call.name), asked = field(call.asked), did = field(call.did), undo = field(call.undo), reversal = field(call.reversal), question = field(call.question);
  if (!isKind(kind)) return { deny: TOOL_TEXT.rulingNoKind };
  if (name === '') return { deny: TOOL_TEXT.rulingNoName };
  if (asked === '') return { deny: TOOL_TEXT.rulingNoAsked };
  if (did === '') return { deny: TOOL_TEXT.rulingNoDid };
  if (undo === '') return { deny: TOOL_TEXT.rulingNoUndo };
  if (!isReversal(reversal)) return { deny: TOOL_TEXT.rulingNoReversal };
  if (length(name) > NAME_MAX) return { deny: TOOL_TEXT.over('name', NAME_MAX) };
  if (length(asked) > ASKED_MAX) return { deny: TOOL_TEXT.over('asked', ASKED_MAX) };
  if (length(did) > DID_MAX) return { deny: TOOL_TEXT.over('did', DID_MAX) };
  if (length(undo) > UNDO_MAX) return { deny: TOOL_TEXT.over('undo', UNDO_MAX) };
  if (length(question) > QUESTION_MAX) return { deny: TOOL_TEXT.over('question', QUESTION_MAX) };
  return { name, kind, asked, did, undo, reversal, question };
}

/** The answer to a ruling logged with its question pinned as `item`, `pinned` items on the sticky after it. */
export function rulingPinnedText(logged: { id: number }, item: number, pinned: number): string {
  return TOOL_TEXT.rulingPinned(rulingIdText(logged.id), stickyIdText(item), stickyCountText(pinned));
}

/** The answer entries giving every ruling of `targets` one verdict, a line each, and the log after them. */
function rulingsAnswer(log: RulingsLog, targets: readonly Ruling[], call: { verdict: RulingVerdict; outcome: (r: Ruling) => string; now: number }): Logged {
  const outcomes = new Map(targets.map((r) => [r.id, Array.from(call.outcome(r).trim()).slice(0, OUTCOME_MAX).join('')]));
  const line = targets.map((r) => JSON.stringify({ at: new Date(call.now).toISOString(), kind: 'answer', ruling: r.id, verdict: call.verdict, outcome: outcomes.get(r.id) }) + '\n').join('');
  const next = { ...log, rulings: log.rulings.map((r) => (outcomes.has(r.id) ? { ...r, state: call.verdict, outcome: outcomes.get(r.id)! } : r)) };
  return { text: targets.map((r) => TOOL_TEXT.answerVerdict(rulingIdText(r.id), call.verdict)).join(' '), line, next };
}

/** The answer entry for a sticky item taken off with a verdict; null when no live ruling was pinned with that item. */
export function rulingAnswered(log: RulingsLog, call: { sticky: number; verdict: RulingVerdict; outcome: string; now: number }): Logged | null {
  const target = log.rulings.find((r) => r.sticky === call.sticky && r.state === 'live');
  return target === undefined ? null : rulingsAnswer(log, [target], { verdict: call.verdict, outcome: () => call.outcome, now: call.now });
}

/** `targets`: the rulings the person's own press or prompt answered, as they stood; `log` the file after it. */
export type Pressed = Logged & { targets: Ruling[] };

/** The outcome logged for the person's own press or prompt; a card leaves it out, as its state already says it. */
export const OWN_OUTCOME: Record<RulingVerdict, string> = { kept: 'kept by the user', flipped: 'undone by the user' };

/** The person's press on keep: each of `ids` still live is kept; null when none is, so a second press writes nothing. */
export function rulingsKept(log: RulingsLog, ids: readonly number[], now: number): Pressed | null {
  const targets = log.rulings.filter((r) => ids.includes(r.id) && r.state === 'live');
  return targets.length === 0 ? null : { ...rulingsAnswer(log, targets, { verdict: 'kept', outcome: () => OWN_OUTCOME.kept, now }), targets };
}

/** What a press on undo puts in the prompt, the person's own order once sent; none where nothing reverses the ruling or no words say how. */
export function undoText(r: Ruling): string | undefined {
  return r.reversal === 'never' || r.undo === undefined ? undefined : `Undo "${r.name}" (${rulingIdText(r.id)}): ${r.undo}`;
}

/** What a press on answer puts in the prompt, for the person to end: the question by its decision's name, else by its own first words. */
export function answerText(item: GodSpeedStickyItem, r: Ruling | undefined): string {
  const words = item.text.split(/\s+/);
  return `About "${r?.name ?? `${words.slice(0, ANSWER_WORDS).join(' ')}${words.length > ANSWER_WORDS ? '…' : ''}`}" (${stickyIdText(item.id)}): `;
}

/** What a press adds after the prompt box's draft: its words, on a line of their own past other text; '' when they are already there. */
export function promptAppended(draft: string, words: string): string {
  if (draft.includes(words)) return '';
  return draft.trim() === '' || draft.endsWith('\n') ? words : `\n${words}`;
}

/** The rulings a sent prompt undoes, by the undo words it still holds whole; null when it holds none. */
export function rulingsUndone(log: RulingsLog, prompt: string, now: number): Pressed | null {
  const targets = log.rulings.filter((r) => { const words = undoText(r); return r.state !== 'flipped' && words !== undefined && prompt.includes(words); });
  return targets.length === 0 ? null : { ...rulingsAnswer(log, targets, { verdict: 'flipped', outcome: () => OWN_OUTCOME.flipped, now }), targets };
}

/** The sticky without the items `targets` were pinned with while live, and the line telling the model each is answered, '' when none was pinned. */
export function stickyPressed(sticky: GodSpeedSticky, targets: readonly Ruling[], verdict: RulingVerdict): { next: GodSpeedSticky; note: string } {
  const answered = targets.flatMap((r) => { const item = r.state === 'live' ? sticky.items.find((i) => i.id === r.sticky) : undefined; return item === undefined ? [] : [{ r, item }]; });
  if (answered.length === 0) return { next: sticky, note: '' };
  const gone = new Set(answered.map(({ item }) => item.id));
  return { next: { ...sticky, items: sticky.items.filter((i) => !gone.has(i.id)) }, note: TOOL_TEXT.pressed(answered.map(({ r, item }) => `${stickyIdText(item.id)} (${rulingIdText(r.id)}, ${r.name})`), verdict) };
}

/**
 * The rulings listed on their own, oldest first: a live ruling pinned with an item still on the sticky is shown with
 * that item instead, so it is listed once; it joins the list once answered, or once its item is gone.
 */
export function rulingsListed(log: RulingsLog, sticky: GodSpeedSticky): Ruling[] {
  return log.rulings.filter((r) => r.state !== 'live' || r.sticky === undefined || !sticky.items.some((item) => item.id === r.sticky));
}

/** What waits on the person: the pinned questions, and the standing decisions no pinned question carries. */
export function waitingOf(log: RulingsLog, sticky: GodSpeedSticky): { needing: number; toReview: number } {
  return { needing: sticky.items.length, toReview: rulingsListed(log, sticky).filter((r) => r.state === 'live').length };
}

/** Each reversal's place in every list of rulings: never first, step last. */
export const RULING_WEIGHT: Record<RulingReversal, number> = { never: 0, rework: 1, step: 2 };

/** `rulings` newest first, then by how far each reverses: never, rework, step; the order every list of rulings keeps. */
export function rulingsByWeight(rulings: readonly Ruling[]): Ruling[] {
  return rulings.map((r, i) => ({ r, i })).sort((a, b) => RULING_WEIGHT[a.r.reversal] - RULING_WEIGHT[b.r.reversal] || b.i - a.i).map((e) => e.r);
}

/** `R4 scope · {name}: {did} (undo: {undo})`; a legacy ruling reads `R4 {name}: {sentence}`. */
export function rulingLine(r: Ruling): string {
  return `${rulingIdText(r.id)} ${r.kind === undefined ? '' : `${r.kind} · `}${r.name}: ${r.did}${r.undo === undefined ? '' : ` (undo: ${r.undo})`}`;
}

/** The ruling pinned with `item`: the newest live one naming its id, since /clear restarts the ids and the log stays. */
export function rulingOfItem(log: RulingsLog, item: GodSpeedStickyItem): Ruling | undefined {
  return [...log.rulings].reverse().find((r) => r.sticky === item.id && r.state === 'live');
}

/** What an item's ruling did meanwhile, read from the log, else from the sentence the item itself holds. */
export function rulingMeanwhile(log: RulingsLog, item: GodSpeedStickyItem): string | undefined {
  const r = rulingOfItem(log, item);
  return r === undefined ? item.ruling : `${r.did}${r.undo === undefined ? '' : `; undo: ${r.undo}`}`;
}

/** What the model is told after a compaction: the listed rulings still live, so it keeps to them; none when there are none. */
export function rulingLines(log: RulingsLog, sticky: GodSpeedSticky): string[] {
  const live = rulingsByWeight(rulingsListed(log, sticky).filter((r) => r.state === 'live'));
  if (live.length === 0) return [];
  return [['Rulings you took for the user that still stand; each holds until the user reverses it:', ...live.map((r) => `- ${rulingLine(r)}`)].join('\n')];
}

/**
 * What `god_speed_off` lists at the end of the work: each ruling logged since god speed went on (`since`), then each
 * item still pinned whose ruling is not among them, one line each. `count` is the rulings of the run: those logged, plus
 * each item pinned with a ruling in the run whose log line failed, so a ruling the log lost never reads as none decided,
 * plus those of the run the user cleared, which are counted and never listed.
 */
export function rulingsEndLines(log: RulingsLog, sticky: GodSpeedSticky, since: number | null): { count: number; lines: string[] } {
  const run = rulingsByWeight(log.rulings.filter((r) => since === null || Date.parse(r.at) >= since));
  const pinnedWith = (r: Ruling) => (r.state === 'live' && r.sticky !== undefined ? sticky.items.find((item) => item.id === r.sticky) : undefined);
  const lines = run.map((r) => {
    const item = pinnedWith(r);
    return TOOL_TEXT.offRuling(rulingLine(r), item === undefined ? undefined : { item: stickyIdText(item.id), question: item.text });
  });
  const shown = new Set(run.map(pinnedWith).filter((item) => item !== undefined).map((item) => item.id));
  const logged = new Set(run.map((r) => r.sticky).filter((id) => id !== undefined));
  let unlogged = 0;
  for (const item of sticky.items) {
    if (!shown.has(item.id)) lines.push(TOOL_TEXT.offPinned(stickyHeading(item), item.text, rulingMeanwhile(log, item)));
    if (item.ruling !== undefined && !logged.has(item.id) && (since === null || item.at >= since)) unlogged += 1;
  }
  const cleared = (log.reset?.rulings ?? []).filter((r) => since === null || Date.parse(r.at) >= since).length;
  return { count: run.length + unlogged + cleared, lines };
}
