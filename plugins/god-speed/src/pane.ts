// The Sticky pane as a tree of plain nodes: what waits on the person first, each such item an open card; then every
// decision still to review as a titled row between rules, the hardest to undo on top; then the settled ones behind one
// line, then Reset. A press opens a row, keeps a decision, puts its undo in the prompt or clears the board. The engine scrolls what does not fit.

import { answerButton, button, closedRow, column, keepAll, openCard, openCardRows, peekRows, resetButton, row, text, wrappedRows, type CardNode } from './card';
import { rulingIdText, rulingOfItem, rulingsByWeight, rulingsListed, RULING_WEIGHT, type Ruling, type RulingsLog } from './rulings';
import { stickyIdText, waitingText, type GodSpeedSticky, type GodSpeedStickyItem } from './sticky';

const SITE = 'pane';
export const SETTLED_KEY = `${SITE}:settled`;
export const paneFoldKey = (r: Ruling): string => `${SITE}:${rulingIdText(r.id)}`;
/** `opened`: the fold keys the person opened; `isResetArmed`: Reset was pressed once and waits for the second press. */
export type PaneView = { columns: number; rows: number; now: number; opened: ReadonlySet<string>; isResetArmed?: boolean };

/** How much a closed row shows, by the room: what the person got and a rule between rows, what they got alone, the title alone. */
export type PaneDensity = { peek: boolean; rules: boolean };
const DENSITIES: readonly PaneDensity[] = [{ peek: true, rules: true }, { peek: true, rules: false }, { peek: false, rules: false }];

/** The roomiest density whose rows fit `room`; past the tightest the engine scrolls. `peeks`: each closed row's peek rows; `open`: the rows its open cards take; a rule stands between any two decisions and before keep all. */
export function densityFor(room: number, peeks: readonly number[], open: number, cards: number): PaneDensity {
  const closed = peeks.length, peeked = peeks.reduce((n, rows) => n + rows, 0);
  const rowsAt = (d: PaneDensity): number => closed + (d.peek ? peeked : 0) + open + (d.rules && closed + cards > 1 ? closed + cards : 0);
  return DENSITIES.find((d) => rowsAt(d) <= room) ?? DENSITIES[DENSITIES.length - 1]!;
}

/** A pinned item whose ruling the log does not hold: its question, and the sentence it was pinned with. */
function looseItem(item: GodSpeedStickyItem, columns: number): CardNode {
  return column([
    text(item.text, { bold: true, color: 'warning', wrap: 'wrap' }),
    ...(item.ruling === undefined ? [] : [text(item.ruling, { dimColor: true, wrap: 'wrap' })]),
    row([answerButton(SITE, item.id)]),
  ], { borderStyle: 'round', borderDimColor: true, paddingX: 1, width: columns, key: stickyIdText(item.id) });
}

export function paneTree(sticky: GodSpeedSticky, log: RulingsLog, view: PaneView): CardNode {
  const columns = Math.max(12, view.columns), rule = text('─'.repeat(columns), { dimColor: true });
  const pinned = [...sticky.items].reverse().map((item) => ({ item, r: rulingOfItem(log, item) }))
    .sort((a, b) => RULING_WEIGHT[a.r?.reversal ?? 'step'] - RULING_WEIGHT[b.r?.reversal ?? 'step']);
  const listed = rulingsByWeight(rulingsListed(log, sticky));
  const live = listed.filter((r) => r.state === 'live'), settled = listed.filter((r) => r.state !== 'live');
  const cardView = (r: Ruling, question?: string) => ({ columns, now: view.now, site: SITE, canAnswer: true, ...(question === undefined ? { foldKey: paneFoldKey(r) } : { question }) });
  const isOpen = (r: Ruling): boolean => view.opened.has(paneFoldKey(r));

  const needs = pinned.map(({ item, r }) => (r === undefined ? looseItem(item, columns) : openCard(r, cardView(r, item.text))));
  const needsRows = pinned.reduce((n, { item, r }) => n + (r === undefined ? 3 + wrappedRows(item.text, columns - 4) + (item.ruling === undefined ? 0 : wrappedRows(item.ruling, columns - 4)) : openCardRows(r, cardView(r, item.text))), 0);
  const openRows = live.filter(isOpen).reduce((n, r) => n + openCardRows(r, cardView(r)), 0);
  const cards = live.filter(isOpen).length;
  const isWritten = sticky.items.length > 0 || log.rulings.length > 0;
  // Beside the lists: the head and its rule, keep all, the settled line, Reset.
  const room = view.rows - 2 - (isWritten ? 1 : 0) - needsRows - (live.length > 1 ? 1 : 0) - (settled.length > 0 ? 1 : 0);
  const density = densityFor(room, live.filter((r) => !isOpen(r)).map((r) => peekRows(r, columns)), openRows, cards);
  const drawn = (r: Ruling, peek: boolean): CardNode => (isOpen(r) ? openCard(r, cardView(r)) : closedRow(r, { columns, peek, foldKey: paneFoldKey(r) }));

  const areSettledOpen = view.opened.has(SETTLED_KEY);
  return column([
    text(waitingText({ needing: pinned.length, toReview: live.length }), { bold: true, ...(pinned.length > 0 ? { color: 'warning' } : {}) }),
    rule,
    ...needs,
    ...live.flatMap((r, i) => [...(density.rules && i > 0 ? [rule] : []), drawn(r, density.peek)]),
    ...(live.length > 1 ? [...(density.rules ? [rule] : []), keepAll(SITE, live.map((r) => r.id))] : []),
    ...(settled.length === 0 ? [] : [row([button(SETTLED_KEY, { do: 'fold', key: SETTLED_KEY }, [text(`${areSettledOpen ? '▾' : '▸'} ${settled.length} settled`, { dimColor: true })])])]),
    ...(areSettledOpen ? settled.map((r) => drawn(r, false)) : []),
    ...(isWritten ? [resetButton(SITE, view.isResetArmed === true)] : []),
  ]);
}
