import { describe, expect, it } from 'vitest';
import { clip, closedRow, elements, KIND_TONE, openCard, openCardRows, peekRows, wrappedRows, type CardNode, type CardView } from '../plugins/god-speed/src/card';
import type { Ruling } from '../plugins/god-speed/src/rulings';
import { buttonsOf, linesOf } from '../plugins/god-speed/tests/lines';

const AT = Date.parse('2026-12-12T10:04:00Z');
const R: Ruling = { id: 4, at: '2026-12-12T10:04:00Z', name: 'Export only', kind: 'scope', asked: 'export and import', did: 'the export is built, the import is not', undo: 'build the import too', reversal: 'step', state: 'live' };
const NOTE: Ruling = { id: 1, at: '2026-12-12T10:04:00Z', name: 'Window fallback', did: 'Kept the window.', reversal: 'step', state: 'live' };
const view = (extra: Partial<CardView> = {}): CardView => ({ columns: 40, now: AT + 5 * 60_000, site: 's', canAnswer: true, ...extra });

describe('card', () => {
  it.each([
    ['short', 5, 'short'], ['short', 4, 'sho…'], ['two  \n lines', 20, 'two lines'], ['cut here', 5, 'cut…'], ['⚡⚡', 3, '⚡…'], ['x', 0, ''],
  ])('clips %j to %i cells', (value, columns, out) => {
    expect(clip(value, columns)).toBe(out);
  });

  it.each([
    ['', 10, 1], ['one two', 7, 1], ['one two', 6, 2], ['abcdefghij', 5, 2], ['ab cdefghij', 5, 3], ['abcdefghij k', 5, 3],
  ])('folds %j in %i cells to %i rows', (value, width, rows) => {
    expect(wrappedRows(value, width)).toBe(rows);
  });

  it.each([
    ['its kind', R, false, 'scope', { color: KIND_TONE.scope }],
    ['a hard reversal over its kind', { ...R, reversal: 'never' }, false, 'cannot be undone', { color: 'error', bold: true }],
    ['a costly one too', { ...R, reversal: 'rework' }, false, 'costly to undo', { color: 'warning', bold: true }],
    ['a waiting question over both', { ...R, reversal: 'never' }, true, 'needs you', { color: 'warning', bold: true }],
    ['the answer over all', { ...R, reversal: 'never', state: 'kept' }, true, '✓ kept', { dimColor: true }],
    ['undone', { ...R, state: 'flipped' }, false, '↺ undone', { dimColor: true }],
    ['a sentence of the old shape', NOTE, false, 'note', { dimColor: true }],
  ] as const)('a closed row marks %s', (_what, r, isWaiting, mark, props) => {
    const row = closedRow(r, { columns: 40, peek: false, foldKey: 'k', isWaiting });
    expect(linesOf(row)).toEqual([`▌ ${r.name}${' '.repeat(40 - 2 - r.name.length - mark.length)}${mark}`]);
    const title = (row.children![0] as { children: { props: unknown }[] }).children;
    expect(title[title.length - 1]!.props).toEqual(props);
    expect(buttonsOf(row, (b) => b.press)).toEqual(new Map([['k', { do: 'fold', key: 'k' }]]));
  });

  it('a node that cannot be made is handed over and left out; its neighbours are still made', () => {
    const failed: string[] = [];
    const tree: CardNode = { type: 'Box', props: {}, children: [{ type: 'Button' as const, props: { key: 'bad' } }, { type: 'Text' as const, props: {}, children: ['kept'] }] };
    const made = elements(tree, (node, children) => {
      if (node.props.key === 'bad') throw new Error('refused');
      return [node.type, ...children];
    }, (error) => failed.push((error as Error).message));
    expect([made, failed]).toEqual([['Box', ['Text', 'kept']], ['refused']]);
  });

  it('a closed row peeks at what the person got, whole; too narrow for its mark, it keeps the title', () => {
    expect(linesOf(closedRow(R, { columns: 30, peek: true, foldKey: 'k' }))).toEqual(['▌ Export only           scope', '  the export is built, the import is not'].map((l, i) => (i === 0 ? `▌ Export only${' '.repeat(30 - 2 - 11 - 5)}scope` : l)));
    expect([peekRows(R, 40), peekRows(R, 39), peekRows(R, 21)]).toEqual([1, 2, 3]);
    expect([16, 17].map((columns) => linesOf(closedRow(R, { columns, peek: false, foldKey: 'k' })))).toEqual([['▌ Export only'], ['▌ Export…   scope']]);
  });

  it.each([
    ['live', R, {}, ['│ Export onlyR4', '│ scope · 5m ago', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ to undobuild the import too', '│ [ keep ]  [ undo ]'],
      { 's:keep:R4': { do: 'keep', ids: [4] }, 's:undo:R4': { do: 'undo', id: 4 } }],
    ['live, foldable, its question waiting', { ...R, sticky: 2 }, { foldKey: 'k', question: 'Import too?' },
      ['│ Export onlyR4', '│ scope · 5m ago', '│ Import too?', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ to undobuild the import too', '│ [ keep ]  [ undo ]  [ answer ]  [ dismiss ]'],
      { k: { do: 'fold', key: 'k' }, 'k:dismiss': { do: 'fold', key: 'k' }, 's:keep:R4': { do: 'keep', ids: [4] }, 's:undo:R4': { do: 'undo', id: 4 }, 's:answer:S2': { do: 'answer', item: 2 } }],
    ['beyond undo', { ...R, reversal: 'never', undo: 'the import data' }, {}, ['│ Export onlyR4', '│ scope · 5m ago · cannot be undone', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ now gonethe import data', '│ [ keep ]'],
      { 's:keep:R4': { do: 'keep', ids: [4] } }],
    ['kept by a press', { ...R, state: 'kept', outcome: 'kept by the user' }, {}, ['│ Export onlyR4', '│ scope · 5m ago · ✓ kept', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ to undobuild the import too', '│ [ undo ]'],
      { 's:undo:R4': { do: 'undo', id: 4 } }],
    ['undone in words', { ...R, state: 'flipped', outcome: 'built the import' }, {}, ['│ Export onlyR4', '│ scope · 5m ago · ↺ undone', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ thenbuilt the import'], {}],
    ['pinned once, its question gone', { ...R, sticky: 2, reversal: 'never' }, {}, ['│ Export onlyR4', '│ scope · 5m ago · cannot be undone', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ now gonebuild the import too', '│ [ keep ]'], { 's:keep:R4': { do: 'keep', ids: [4] } }],
    ['of the old shape', NOTE, {}, ['│ Window fallbackR1', '│ note · 5m ago', '│ you gotKept the window.', '│ [ keep ]'], { 's:keep:R1': { do: 'keep', ids: [1] } }],
    ['not in the log', R, { canAnswer: false }, ['│ Export only', '│ scope · 5m ago', '│ you askedexport and import', '│ you gotthe export is built, the import is not', '│ to undobuild the import too'], {}],
  ] as const)('an open card, %s', (_what, r, extra, lines, presses) => {
    const card = openCard(r, view(extra));
    expect(linesOf(card)).toEqual(lines);
    expect(Object.fromEntries(buttonsOf(card, (b) => b.press))).toEqual(presses);
    // At a width nothing folds, the card is its lines and its border.
    expect(openCardRows(r, view({ ...extra, columns: 200 }))).toBe(lines.length + 2);
  });

  it('counts the rows its long fields fold to', () => {
    expect([openCardRows(R, view({ columns: 200 })), openCardRows(R, view({ columns: 53 })), openCardRows(R, view({ columns: 52 }))]).toEqual([8, 8, 9]);
  });
});
