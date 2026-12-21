// The Sticky pane as plain data: a tally, the pinned items ("Needs you") and the rulings ("Decided") drawn as cards by
// weight, each row a list of styled parts the adapter turns into Ink. Every rule is here: widths, folding, the cut.

import { cells } from './band';
import { RULING_WEIGHT, rulingIdText, rulingOfItem, rulingsByWeight, rulingsListed, type Ruling, type RulingKind, type RulingReversal, type RulingsLog } from './rulings';
import { stickyIdText, type GodSpeedSticky } from './sticky';

export type PaneStyle = 'bar' | 'label' | 'chip' | 'title' | 'plain' | 'quiet' | 'struck' | 'warn' | 'strong';
/** A run of text in one style; `kind` colours a bar, a label or a chip, and is absent for a legacy note. */
export type PanePart = { text: string; style: PaneStyle; kind?: RulingKind };
export type PaneRow = PanePart[];
export type PaneCard = { key: string; rows: PaneRow[] };
export type PaneLayout = { tally: PaneRow; needs: PaneCard[]; decided: PaneCard[]; older: number };

/** The tally's chips in this order. */
export const TALLY_ORDER: readonly RulingKind[] = ['loss', 'outward', 'spend', 'scope', 'behaviour', 'foundation', 'unchecked'];
const BAR = '▌ ';
const FIELDS = ['asked', 'did', 'undo'] as const;
const LABEL_CELLS = 5;
const FIELD_INDENT = 2 + LABEL_CELLS + 2;

const MARKS: Record<RulingReversal, { full: PanePart; line: PanePart }> = {
  step: { full: { text: '↩ one step', style: 'quiet' }, line: { text: '↩', style: 'quiet' } },
  rework: { full: { text: '↩ rework', style: 'warn' }, line: { text: '↩ rework', style: 'warn' } },
  never: { full: { text: '✕ cannot undo', style: 'strong' }, line: { text: '✕ cannot undo', style: 'strong' } },
};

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

/** The older-rulings line, which keeps the file's whole path. */
export function paneOlderText(older: number, path: string): string {
  return `+${older} older — ${path}`;
}

/** `text` folded at spaces into rows of `width` cells at most; a word longer than a row is cut across rows. */
export function wrap(text: string, width: number): string[] {
  const rows: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter((w) => w !== '')) {
    let rest = word;
    while (cells(rest) > width) {
      if (cur !== '') { rows.push(cur); cur = ''; }
      let head = '';
      for (const ch of Array.from(rest)) {
        if (head !== '' && cells(head + ch) > width) break;
        head += ch;
      }
      rows.push(head);
      rest = rest.slice(head.length);
    }
    if (cur === '') cur = rest;
    else if (cells(`${cur} ${rest}`) <= width) cur = `${cur} ${rest}`;
    else { rows.push(cur); cur = rest; }
  }
  if (cur !== '') rows.push(cur);
  return rows.length === 0 ? [''] : rows;
}

const rowsOf = (text: string, columns: number): number => Math.max(1, Math.ceil(cells(text) / Math.max(1, columns)));

const width = (row: PaneRow): number => row.reduce((n, p) => n + cells(p.text), 0);

/** `left`, then the mark flush right: the gap is spaces, `name` cut so the row fits. */
function headRow(columns: number, left: PanePart[], mark: PanePart | undefined, name?: PanePart): PaneRow {
  const markCells = mark === undefined ? 0 : 2 + cells(mark.text);
  const named = name === undefined ? [] : [{ ...name, text: clip(name.text, Math.max(1, columns - width(left) - markCells)) }];
  const row = [...left, ...named];
  return mark === undefined ? row : [...row, { text: ' '.repeat(Math.max(2, columns - width(row) - cells(mark.text))), style: 'plain' }, mark];
}

const FIELD_ROWS = 2;

/** Each field wrapped into `FIELD_ROWS` rows at most under the value column; the text past them is clipped with the ellipsis. */
const fieldRows = (r: Ruling, columns: number, kind: RulingKind): PaneRow[] => FIELDS.flatMap((key) => {
  const room = Math.max(1, columns - cells(BAR) - FIELD_INDENT);
  const rows = wrap(r[key] ?? '', room);
  const shown = rows.length > FIELD_ROWS ? [...rows.slice(0, FIELD_ROWS - 1), clip(rows.slice(FIELD_ROWS - 1).join(' '), room)] : rows;
  return (shown.length === 0 ? [''] : shown).map((text, i): PaneRow => [
    { text: BAR, style: 'bar', kind }, { text: `  ${(i === 0 ? key : '').padEnd(LABEL_CELLS)}  `, style: 'quiet' }, { text, style: 'plain' },
  ]);
});

const labelText = (kind: RulingKind | undefined): string => (kind === undefined ? 'NOTE' : kind.toUpperCase());

/** A pinned item: its question wrapped, and the ruling it went with; full whatever the room. */
function pinnedCard(item: { id: number; text: string; ruling?: string }, r: Ruling | undefined, columns: number): PaneCard {
  const kind = r?.kind;
  const head = headRow(columns, [{ text: BAR, style: 'bar', ...(kind === undefined ? {} : { kind }) }, { text: `${labelText(kind)} · ${stickyIdText(item.id)}`, style: 'label', ...(kind === undefined ? {} : { kind }) }], kind === undefined ? undefined : MARKS[r!.reversal].full);
  const title = wrap(item.text, Math.max(1, columns - cells(BAR))).map((t): PaneRow => [{ text: BAR, style: 'bar', ...(kind === undefined ? {} : { kind }) }, { text: t, style: 'title' }]);
  const meanwhile = r?.did ?? item.ruling;
  const body = kind !== undefined ? fieldRows(r!, columns, kind)
    : meanwhile === undefined ? [] : [[{ text: BAR, style: 'bar' }, { text: clip(`  ${meanwhile}`, columns - cells(BAR)), style: 'quiet' }] as PaneRow];
  return { key: stickyIdText(item.id), rows: [head, ...title, ...body] };
}

const ANSWERED = { kept: '✓ kept', flipped: '↺ flipped' } as const;

/** A ruling as one row: bar, `SCOPE R4`, its name, the mark flush right. */
function lineCard(r: Ruling, columns: number): PaneCard {
  const key = rulingIdText(r.id);
  if (r.state !== 'live') {
    const row = headRow(columns, [{ text: BAR, style: 'quiet' }, { text: `${labelText(r.kind)} ${key} · `, style: 'quiet' }], { text: ANSWERED[r.state], style: 'quiet' }, { text: r.name, style: r.state === 'flipped' ? 'struck' : 'quiet' });
    return { key, rows: [row] };
  }
  const kind = r.kind === undefined ? {} : { kind: r.kind };
  const left: PanePart[] = [{ text: BAR, style: 'bar', ...kind }, { text: labelText(r.kind), style: 'label', ...kind }, { text: ` ${key} · `, style: 'plain' }];
  return { key, rows: [headRow(columns, left, r.kind === undefined ? undefined : MARKS[r.reversal].line, { text: r.name, style: 'plain' })] };
}

/** A live legacy ruling in full: its one-line form, then the sentence it was logged with. */
function noteCard(r: Ruling, columns: number): PaneCard {
  const line = lineCard(r, columns);
  return { key: line.key, rows: [...line.rows, [{ text: BAR, style: 'bar' }, { text: clip(`  ${r.did}`, Math.max(1, columns - cells(BAR))), style: 'quiet' }]] };
}

/** A live ruling in full: head, name, asked, did, undo; a legacy one as its note. */
function fullCard(r: Ruling, columns: number): PaneCard {
  if (r.kind === undefined) return noteCard(r, columns);
  const kind = r.kind;
  const head = headRow(columns, [{ text: BAR, style: 'bar', kind }, { text: `${labelText(kind)} · ${rulingIdText(r.id)}`, style: 'label', kind }], MARKS[r.reversal].full);
  const name: PaneRow = [{ text: BAR, style: 'bar', kind }, { text: clip(r.name, columns - cells(BAR)), style: 'title' }];
  return { key: rulingIdText(r.id), rows: [head, name, ...fieldRows(r, columns, kind)] };
}

/** `{n} decisions`, a chip per kind present in `TALLY_ORDER`, `{m} need you` flush right; chips that do not fit are left off. */
function tallyRow(log: RulingsLog, needing: number, columns: number): PaneRow {
  const n = log.rulings.length;
  const right: PanePart[] = needing === 0 ? [] : [{ text: `${needing} need you`, style: 'warn' }];
  const row: PaneRow = [{ text: clip(`${n} decision${n === 1 ? '' : 's'}`, columns), style: 'title' }];
  const reserve = right.length === 0 ? 0 : 2 + cells(right[0]!.text);
  for (const kind of TALLY_ORDER) {
    const count = log.rulings.filter((r) => r.kind === kind).length;
    if (count === 0) continue;
    const chip: PanePart[] = [{ text: ' ', style: 'plain' }, { text: ` ${kind.toUpperCase()} ${count} `, style: 'chip', kind }];
    if (width(row) + width(chip) + reserve > columns) break;
    row.push(...chip);
  }
  return right.length === 0 ? row : [...row, { text: ' '.repeat(Math.max(2, columns - width(row) - cells(right[0]!.text))), style: 'plain' }, right[0]!];
}

/**
 * The pane from the sticky and the log, `view.columns` wide and `view.rows` high. Pinned items stay full. The rulings
 * (never, rework, step; newest first inside a weight) keep their full card while live, a blank row between two full cards when room allows it for all; when the rows run
 * short the blanks go first, then the cards fold to one line from the bottom (step first), then are cut from the bottom with the newest kept, the count left out shown as `older` on a line holding `view.path` whole.
 */
export function paneLayout(sticky: GodSpeedSticky, log: RulingsLog, view: { columns: number; rows: number; path: string }): PaneLayout {
  const columns = Math.max(2, view.columns);
  const pinned = sticky.items.map((item) => ({ item, r: rulingOfItem(log, item) }));
  const byWeight = [...pinned].reverse().sort((a, b) => RULING_WEIGHT[a.r?.reversal ?? 'step'] - RULING_WEIGHT[b.r?.reversal ?? 'step']);
  const needs = byWeight.map(({ item, r }) => pinnedCard(item, r, columns));
  const listed = rulingsByWeight(rulingsListed(log, sticky));
  const room = view.rows - 1 - 1 - Math.max(1, needs.reduce((n, c) => n + c.rows.length, 0)) - 1;
  const newest = listed.reduce((id, r) => Math.max(id, r.id), 0);
  const line = listed.map((r) => lineCard(r, columns));
  const forms = listed.map((r, i) => (r.state === 'live' ? fullCard(r, columns) : line[i]!));
  const total = (shown: readonly number[]): number => shown.reduce((n, i) => n + forms[i]!.rows.length, 0);
  // The older line keeps the file's whole path, so it takes as many rows as that path wraps to.
  const olderRows = (shown: readonly number[]): number => (shown.length < listed.length ? rowsOf(paneOlderText(listed.length - shown.length, view.path), columns) : 0);
  const all = listed.map((_r, i) => i);
  // One blank row between two full cards, only when every card fits full with them; else none, before any card folds.
  const blank = (i: number, shown: readonly number[]): boolean => forms[i] !== line[i] && shown[shown.indexOf(i) + 1] !== undefined && forms[shown[shown.indexOf(i) + 1]!] !== line[shown[shown.indexOf(i) + 1]!];
  const gaps = all.filter((i) => blank(i, all)).length;
  const spaced = total(all) + gaps <= room;
  for (let i = listed.length - 1; i >= 0 && total(all) > room; i -= 1) forms[i] = line[i]!;
  let kept = all;
  while (total(kept) + olderRows(kept) > room) {
    const drop = [...kept].reverse().find((i) => listed[i]!.id !== newest);
    if (drop === undefined) break;
    kept = kept.filter((i) => i !== drop);
  }
  const gap: PaneRow = [{ text: ' ', style: 'plain' }];
  const decided = kept.map((i) => (spaced && blank(i, kept) ? { ...forms[i]!, rows: [...forms[i]!.rows, gap] } : forms[i]!));
  return { tally: tallyRow(log, sticky.items.length, columns), needs, decided, older: listed.length - kept.length };
}
