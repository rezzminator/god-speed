// One decision as the person reads it, the same in the Sticky pane and in the transcript: a closed row (its title, what
// it touches, a line of what they got) that a press opens to a card (what they asked, what they got, how to undo it)
// holding the two answers they can press, keep and undo. Pure: a tree of plain nodes leaves, each Button naming the
// `press` the adapter runs.

import { cells } from './band';
import { OWN_OUTCOME, rulingIdText, undoText, type Ruling, type RulingKind, type RulingReversal } from './rulings';
import { stickyIdText } from './sticky';
import { agoText } from './switch';

/** What a press does: arms or confirms Reset, folds a row, logs the person's `kept` on rulings, or puts in the prompt a ruling's undo words or the start of an answer to a pinned `item`. */
export type Press = { do: 'reset' } | { do: 'fold'; key: string } | { do: 'keep'; ids: number[] } | { do: 'undo'; id: number } | { do: 'answer'; item: number };
export type CardNode = { type: 'Box' | 'Text' | 'Button'; props: Record<string, string | number | boolean>; press?: Press; children?: (CardNode | string)[] };

/** Each kind's own colour, from the theme names the band accepts; loss and outward the strongest. */
export const KIND_TONE: Record<RulingKind, string> = { loss: 'error', outward: 'warning', spend: 'remember', scope: 'suggestion', behaviour: 'success', foundation: 'merged', unchecked: 'permission' };
/** The reversals worth a warning; one step, the common case, is said by its undo button alone. */
const REVERSAL_MARK: Partial<Record<RulingReversal, { text: string; tone: string }>> = { never: { text: 'cannot be undone', tone: 'error' }, rework: { text: 'costly to undo', tone: 'warning' } };
const STATE_MARK = { kept: '✓ kept', flipped: '↺ undone' } as const;
const LABEL_CELLS = 11;
/** A card's border and padding, both sides. */
const FRAME_CELLS = 4;
const BAR = '▌ ';

export const text = (value: string, props: CardNode['props'] = {}): CardNode => ({ type: 'Text', props, children: [value] });
export const box = (props: CardNode['props'], children: CardNode[]): CardNode => ({ type: 'Box', props, children });
export const column = (children: CardNode[], props: CardNode['props'] = {}): CardNode => box({ flexDirection: 'column', ...props }, children);
export const row = (children: CardNode[], props: CardNode['props'] = {}): CardNode => box({ flexDirection: 'row', ...props }, children);
/** A run of texts drawn as one Text: what a Button can hold, never a Box. */
const run = (children: CardNode[]): CardNode => ({ type: 'Text', props: {}, children });
export const button = (key: string, press: Press, children: CardNode[]): CardNode => ({ type: 'Button', props: { key, plain: true }, press, children });
/** `node` made of a surface's elements by `make`; a child that cannot be made is handed to `failed` and left out, so the rest still draws. */
export function elements(node: CardNode | string, make: (node: CardNode, children: unknown[]) => unknown, failed: (error: unknown) => void): unknown {
  if (typeof node === 'string') return node;
  return make(node, (node.children ?? []).flatMap((child) => {
    try { return [elements(child, make, failed)]; }
    catch (error) { failed(error); return []; }
  }));
}
/** `value` folded in a block `width` wide. */
export const block = (value: string, width: number, props: CardNode['props'] = {}): CardNode => box({ width, flexShrink: 0 }, [text(value, { wrap: 'wrap', ...props })]);
const labelled = (key: string, label: string, press: Press, primary = false): CardNode => ({ type: 'Button', props: { key, label, ...(primary ? { variant: 'primary' } : {}) }, press });

/** `value` on one line, cut to `columns` cells, an ellipsis marking the cut. */
export function clip(value: string, columns: number): string {
  const line = value.replace(/\s+/g, ' ').trim();
  if (cells(line) <= columns) return line;
  let out = '';
  for (const ch of Array.from(line)) {
    if (cells(out + ch) > columns - 1) break;
    out += ch;
  }
  return columns < 1 ? '' : `${out.trimEnd()}…`;
}

/** How many rows `value` folds to at spaces in rows of `width` cells; a word longer than a row is cut across rows. */
export function wrappedRows(value: string, width: number): number {
  const room = Math.max(1, width);
  let rows = 1, used = 0;
  for (const word of value.split(/\s+/).filter((w) => w !== '')) {
    const size = cells(word);
    if (used > 0 && used + 1 + size <= room) { used += 1 + size; continue; }
    if (used > 0) rows += 1;
    rows += Math.ceil(size / room) - 1;
    used = size % room === 0 ? room : size % room;
  }
  return rows;
}

const toneOf = (r: Ruling): CardNode['props'] => (r.kind === undefined ? { dimColor: true } : { color: KIND_TONE[r.kind] });

/** The word at a row's right: the person's answer, else that its question waits, else the warning of a hard reversal, else what the decision touches. */
function markOf(r: Ruling, isWaiting = false): { text: string; props: CardNode['props'] } {
  if (r.state !== 'live') return { text: STATE_MARK[r.state], props: { dimColor: true } };
  if (isWaiting) return { text: 'needs you', props: { color: 'warning', bold: true } };
  const hard = REVERSAL_MARK[r.reversal];
  if (hard !== undefined) return { text: hard.text, props: { color: hard.tone, bold: true } };
  return { text: r.kind ?? 'note', props: toneOf(r) };
}

/** The rows a closed row's peek takes: what the person got, whole. */
export function peekRows(r: Ruling, columns: number): number {
  return wrappedRows(r.did, Math.max(8, columns) - cells(BAR));
}

/** A closed row, `columns` wide: bar and title, its mark flush right; with `peek`, what the person got under it, whole. */
export function closedRow(r: Ruling, view: { columns: number; peek: boolean; foldKey: string; isWaiting?: boolean }): CardNode {
  const width = Math.max(8, view.columns), mark = markOf(r, view.isWaiting), isLive = r.state === 'live';
  const markText = cells(mark.text) + 2 + cells(BAR) + 8 > width ? '' : mark.text;
  const name = clip(r.name, width - cells(BAR) - (markText === '' ? 0 : cells(markText) + 2));
  const gap = ' '.repeat(Math.max(0, width - cells(BAR) - cells(name) - cells(markText)));
  const title = run([
    text(BAR, isLive ? toneOf(r) : { dimColor: true }),
    text(name, isLive ? { bold: true } : { dimColor: true, ...(r.state === 'flipped' ? { strikethrough: true } : {}) }),
    ...(markText === '' ? [] : [text(gap), text(markText, mark.props)]),
  ]);
  const fold = button(view.foldKey, { do: 'fold', key: view.foldKey }, [title]);
  return view.peek ? column([fold, row([text(' '.repeat(cells(BAR))), block(r.did, width - cells(BAR), { dimColor: true })])]) : fold;
}

const FIELD_WORDS = { asked: 'you asked', did: 'you got', undo: 'to undo', gone: 'now gone', outcome: 'then' } as const;

/** The card's labelled rows, in reading order; a legacy note has only its sentence, an undone decision no undo left. */
function fieldsOf(r: Ruling): { label: string; value: string; props: CardNode['props'] }[] {
  const undoWords = r.reversal === 'never' ? FIELD_WORDS.gone : FIELD_WORDS.undo;
  return [
    ...(r.asked === undefined ? [] : [{ label: FIELD_WORDS.asked, value: r.asked, props: { dimColor: true } }]),
    { label: FIELD_WORDS.did, value: r.did, props: {} },
    ...(r.undo === undefined || r.state === 'flipped' ? [] : [{ label: undoWords, value: r.undo, props: { dimColor: true } }]),
    ...(r.outcome === undefined || (r.state !== 'live' && r.outcome === OWN_OUTCOME[r.state]) ? [] : [{ label: FIELD_WORDS.outcome, value: r.outcome, props: { dimColor: true } }]),
  ];
}

/** `behaviour · 2h 05m ago`, with the warning of a hard reversal or the person's answer. */
function factsOf(r: Ruling, now: number): CardNode[] {
  const at = Date.parse(r.at), mark = markOf(r);
  return [
    text(r.kind ?? 'note', toneOf(r)),
    ...(Number.isNaN(at) ? [] : [text(` · ${agoText(at, now)}`, { dimColor: true })]),
    ...(mark.text === (r.kind ?? 'note') ? [] : [text(' · ', { dimColor: true }), text(mark.text, mark.props)]),
  ];
}

/** Which answers a card offers: keep while the decision is live, undo while it stands and has words that reverse it, a typed answer while its `question` waits. */
function answersOf(r: Ruling, site: string, question: string | undefined): CardNode[] {
  const id = rulingIdText(r.id);
  return [
    ...(r.state === 'live' ? [labelled(`${site}:keep:${id}`, 'keep', { do: 'keep', ids: [r.id] }, true)] : []),
    ...(undoText(r) === undefined || r.state === 'flipped' ? [] : [labelled(`${site}:undo:${id}`, 'undo', { do: 'undo', id: r.id })]),
    ...(question === undefined || r.sticky === undefined ? [] : [answerButton(site, r.sticky)]),
  ];
}

/** The button that starts a typed answer to pinned `item`. */
export const answerButton = (site: string, item: number): CardNode => labelled(`${site}:answer:${stickyIdText(item)}`, 'answer', { do: 'answer', item });

export type CardView = { columns: number; now: number; /** The site drawing it, in every button's key: one ruling may stand in two places. */ site: string; /** The key folding it; absent for a card that stays open. */ foldKey?: string; question?: string; /** False where the log does not hold the ruling, so no answer can be logged on it. */ canAnswer: boolean };

/** The card's buttons: its answers, then `dismiss`, which folds a card that can fold and settles nothing. */
const buttonsOf = (r: Ruling, view: CardView): CardNode[] => [
  ...(view.canAnswer ? answersOf(r, view.site, view.question) : []),
  ...(view.foldKey === undefined ? [] : [labelled(`${view.foldKey}:dismiss`, 'dismiss', { do: 'fold', key: view.foldKey })]),
];

/** A decision opened, `columns` wide: title, facts, the question it waits on, the labelled rows, the answers. */
export function openCard(r: Ruling, view: CardView): CardNode {
  const id = rulingIdText(r.id), inner = Math.max(8, view.columns - FRAME_CELLS);
  const title = text(clip(r.name, inner - cells(id) - 2), { bold: true });
  const shut = view.foldKey, buttons = buttonsOf(r, view);
  return column([
    row([shut === undefined ? title : button(shut, { do: 'fold', key: shut }, [title]), ...(view.canAnswer ? [text(id, { dimColor: true })] : [])], { justifyContent: 'space-between' }),
    row(factsOf(r, view.now)),
    ...(view.question === undefined ? [] : [text(view.question, { bold: true, color: 'warning', wrap: 'wrap' })]),
    ...fieldsOf(r).map((f) => row([box({ width: LABEL_CELLS, flexShrink: 0 }, [text(f.label, { dimColor: true })]), box({ flexShrink: 1, flexGrow: 1 }, [text(f.value, { wrap: 'wrap', ...f.props })])])),
    ...(buttons.length === 0 ? [] : [row(buttons, { columnGap: 2 })]),
  ], { borderStyle: 'round', ...(r.kind === undefined || r.state !== 'live' ? { borderDimColor: true } : { borderColor: KIND_TONE[r.kind] }), paddingX: 1, width: view.columns });
}

/** The rows `openCard` takes. */
export function openCardRows(r: Ruling, view: CardView): number {
  const inner = Math.max(8, view.columns - FRAME_CELLS);
  return 2 + 2 + (view.question === undefined ? 0 : wrappedRows(view.question, inner))
    + fieldsOf(r).reduce((n, f) => n + wrappedRows(f.value, inner - LABEL_CELLS), 0) + (buttonsOf(r, view).length > 0 ? 1 : 0);
}

/** The button that clears the board: pressed once it asks again, and only the second press clears. */
export function resetButton(site: string, isArmed: boolean): CardNode {
  return row([labelled(`${site}:reset`, isArmed ? 'Clear all? press again' : 'Reset', { do: 'reset' })]);
}

/** The button that answers `keep` for several decisions at once. */
export function keepAll(site: string, ids: number[]): CardNode {
  return row([labelled(`${site}:keep-all`, `keep all ${ids.length}`, { do: 'keep', ids })]);
}
