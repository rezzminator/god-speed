import { describe, expect, it } from 'vitest';
import { clip, paneLayout, paneOlderText, wrap, type PaneCard, type PaneRow } from '../plugins/god-speed/src/pane';
import { rulingsParse } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';

const entry = (id: number, minute: number, kind: string, name: string, reversal: string, extra = '') => `{"at":"2026-12-12T10:0${minute}:00Z","id":${id},"kind":"${kind}","name":"${name}","asked":"asked ${name}","did":"did ${name}","undo":"undo ${name}","reversal":"${reversal}"${extra}}`;
const LEGACY = '{"at":"2026-12-12T10:01:00Z","id":1,"kind":"ruling","name":"Window fallback","text":"Kept the window as a fallback."}';
const LEGACY_FLIPPED = ['{"at":"2026-12-12T10:02:00Z","id":2,"kind":"ruling","name":"Legacy route","text":"Dropped the route."}', '{"at":"2026-12-12T10:09:00Z","kind":"answer","ruling":2,"verdict":"flipped","outcome":"x"}'];
const ARCHIVE = '{"at":"2026-12-12T10:03:00Z","id":3,"kind":"loss","name":"Archive reviews","asked":"clean up the activity log","did":"moved them to the archive, deleted nothing","undo":"say delete; the archive copy stays","reversal":"never","sticky":1}';
const PATH = '/h/rulings.s.jsonl';
const text = (row: PaneRow): string => row.map((p) => p.text).join('');
const rows = (cards: PaneCard[]): string[] => cards.flatMap((c) => c.rows.map(text));
const draw = (sticky: GodSpeedSticky, lines: string[], columns: number, height: number) => {
  const out = paneLayout(sticky, rulingsParse(lines.join('\n')), { columns, rows: height, path: PATH });
  return { tally: text(out.tally), needs: rows(out.needs), decided: rows(out.decided), older: out.older };
};
const ONE: GodSpeedSticky = { next: 2, items: [{ id: 1, kind: 'question', text: 'Delete the review records?', ruling: 'moved them', at: 1 }] };

describe('pane', () => {
  it.each([
    ['a decision, no chip for a legacy one', [LEGACY], STICKY_EMPTY, 60, '1 decision'],
    ['chips in fixed order, none pinned', [entry(1, 1, 'unchecked', 'a', 'step'), entry(2, 2, 'scope', 'b', 'step'), entry(3, 3, 'loss', 'c', 'never'), entry(4, 4, 'scope', 'd', 'step'), entry(5, 5, 'foundation', 'e', 'step'), entry(6, 6, 'outward', 'f', 'step'), entry(7, 7, 'spend', 'g', 'step'), entry(8, 8, 'behaviour', 'h', 'step')], STICKY_EMPTY, 100, '8 decisions  LOSS 1   OUTWARD 1   SPEND 1   SCOPE 2   BEHAVIOUR 1   FOUNDATION 1   UNCHECKED 1 '],
    ['need you flush right', [ARCHIVE, LEGACY], ONE, 40, `${'2 decisions  LOSS 1'.padEnd(30)}1 need you`],
    ['chips that do not fit are left off, need you kept', [ARCHIVE, entry(4, 4, 'scope', 'd', 'step')], ONE, 30, `${'2 decisions'.padEnd(20)}1 need you`],
  ])('draws the tally: %s', (_name, lines, sticky, columns, tally) => {
    expect(draw(sticky, lines, columns, 40).tally).toBe(tally);
  });

  const LONG = (did: string) => entry(4, 4, 'scope', 'Long', 'step').replace('"did":"did Long"', `"did":${JSON.stringify(did)}`);
  it.each([
    ['a long did wraps to a second row under the value column', 'moved the reviews to the archive, deleted none', ['▌   did    moved the reviews to the', '▌          archive, deleted none']],
    ['a did of four rows is drawn whole', 'moved the reviews to the archive and deleted nothing at all, kept every copy of each review', ['▌   did    moved the reviews to the', '▌          archive and deleted', '▌          nothing at all, kept', '▌          every copy of each review']],
    ['a very long did ends its fourth row with the ellipsis', 'moved the reviews to the archive and deleted nothing at all, kept every copy of each review in the old place', ['▌   did    moved the reviews to the', '▌          archive and deleted', '▌          nothing at all, kept', '▌          every copy of each revie…']],
  ])('draws a field on four rows at most: %s', (_name, did, expected) => {
    const lines = draw(STICKY_EMPTY, [LONG(did)], 36, 40).decided;
    expect(lines.slice(2, 3 + expected.length)).toEqual(['▌   asked  asked Long', ...expected]);
  });

  it('folds a card with a wrapped field by its row count', () => {
    const did = 'moved the reviews to the archive and deleted nothing';
    const heights = (rows: number) => paneLayout(STICKY_EMPTY, rulingsParse(LONG(did)), { columns: 36, rows, path: PATH }).decided.map((c) => c.rows.length);
    expect([heights(11), heights(10)]).toEqual([[7], [1]]);
  });

  it('draws a pinned card in full, its question wrapped, and a pinned note without a ruling', () => {
    const sticky: GodSpeedSticky = { next: 3, items: [ONE.items[0]!, { id: 2, kind: 'thread', text: 'The signing key is missing from the build machine.', at: 2 }] };
    expect(draw(sticky, [ARCHIVE], 36, 40).needs).toEqual([
      '▌ LOSS · S1            ✕ cannot undo',
      '▌ Delete the review records?',
      '▌   asked  clean up the activity log',
      '▌   did    moved them to the',
      '▌          archive, deleted nothing',
      '▌   undo   say delete; the archive',
      '▌          copy stays',
      '▌ NOTE · S2',
      '▌ The signing key is missing from',
      '▌ the build machine.',
    ]);
  });

  it('draws a pinned item with only the sentence it holds as a note', () => {
    expect(draw(ONE, [], 36, 40).needs).toEqual(['▌ NOTE · S1', '▌ Delete the review records?', '▌   moved them']);
  });

  const STEPS = [LEGACY, ...LEGACY_FLIPPED, entry(4, 4, 'scope', 'No import', 'step'), entry(5, 5, 'outward', 'Held deploy', 'step')];
  it('orders the decided cards never, rework, step, newest first, every live one full with a blank row between full cards, answered ones a line', () => {
    const lines = [...STEPS, entry(6, 6, 'spend', 'Paid runs', 'rework'), entry(7, 7, 'loss', 'Dropped table', 'never')];
    expect(draw(STICKY_EMPTY, lines, 40, 40).decided).toEqual([
      '▌ LOSS · R7                ✕ cannot undo',
      '▌ Dropped table',
      '▌   asked  asked Dropped table',
      '▌   did    did Dropped table',
      '▌   undo   undo Dropped table',
      ' ',
      '▌ SPEND · R6                    ↩ rework',
      '▌ Paid runs',
      '▌   asked  asked Paid runs',
      '▌   did    did Paid runs',
      '▌   undo   undo Paid runs',
      ' ',
      '▌ OUTWARD · R5                ↩ one step',
      '▌ Held deploy',
      '▌   asked  asked Held deploy',
      '▌   did    did Held deploy',
      '▌   undo   undo Held deploy',
      ' ',
      '▌ SCOPE · R4                  ↩ one step',
      '▌ No import',
      '▌   asked  asked No import',
      '▌   did    did No import',
      '▌   undo   undo No import',
      '▌ NOTE R2 · Legacy route       ↺ flipped',
      '▌ NOTE R1 · Window fallback',
      '▌   Kept the window as a fallback.',
    ]);
  });

  const THREE = [entry(5, 5, 'outward', 'Held deploy', 'step'), entry(6, 6, 'spend', 'Paid runs', 'rework'), entry(7, 7, 'loss', 'Dropped table', 'never')];
  // The pane above the decided cards costs 4 rows: tally, "Needs you", its empty line, "Decided".
  it.each([
    ['room for all three full cards and both blank rows', 21, [6, 6, 5]],
    ['one row less drops the blank rows, nothing folds', 20, [5, 5, 5]],
    ['room for exactly the three full cards', 19, [5, 5, 5]],
    ['one row less folds the step card first', 18, [5, 5, 1]],
    ['room for exactly the two full cards and the line', 15, [5, 5, 1]],
    ['one row less folds the rework card next', 14, [5, 1, 1]],
    ['room for exactly the never card and two lines', 11, [5, 1, 1]],
    ['one row less folds the never card last', 10, [1, 1, 1]],
    ['one row more than the three lines changes nothing', 8, [1, 1, 1]],
  ])('folds from the bottom: %s', (_name, height, heights) => {
    const out = paneLayout(STICKY_EMPTY, rulingsParse(THREE.join('\n')), { columns: 40, rows: height, path: PATH });
    expect({ heights: out.decided.map((c) => c.rows.length), older: out.older }).toEqual({ heights, older: 0 });
    expect(out.decided.map((c) => c.key)).toEqual(['R7', 'R6', 'R5']);
  });

  it.each([
    ['one row more than the five lines', 6, ['R7', 'R6', 'R5', 'R4', 'R2'], 0],
    ['exactly the five lines', 5, ['R7', 'R6', 'R5', 'R4', 'R2'], 0],
    ['one row less: the older line takes a row, two are cut', 4, ['R7', 'R6', 'R5'], 2],
    ['room for the older line and two', 3, ['R7', 'R6'], 3],
    ['no room keeps the newest', 0, ['R7'], 4],
    ['an older line whose path wraps to two rows takes both', 4, ['R7', 'R6'], 3, `/h/${'x'.repeat(40)}.jsonl`],
  ])('cuts to the older line: %s', (_name, room, keys, older, path = PATH) => {
    const lines = [...LEGACY_FLIPPED, ...[4, 5, 6, 7].map((id) => entry(id, id, 'scope', `n${id}`, 'step'))];
    const out = paneLayout(STICKY_EMPTY, rulingsParse(lines.join('\n')), { columns: 40, rows: room + 4, path });
    expect({ keys: out.decided.map((c) => c.key), older: out.older }).toEqual({ keys, older });
  });

  it('keeps the newest ruling visible when a heavier older one would take the room', () => {
    const out = paneLayout(STICKY_EMPTY, rulingsParse([entry(1, 1, 'loss', 'old', 'never'), entry(2, 2, 'scope', 'new', 'step')].join('\n')), { columns: 40, rows: 5, path: PATH });
    expect(out.decided.map((c) => c.key)).toEqual(['R2']);
    expect(out.older).toBe(1);
  });

  it('styles an answered ruling dim, a flipped name struck through, and a card by its kind', () => {
    const out = paneLayout(STICKY_EMPTY, rulingsParse([...LEGACY_FLIPPED, entry(3, 3, 'loss', 'Dropped table', 'never')].join('\n')), { columns: 40, rows: 40, path: PATH });
    expect(out.decided.map((c) => c.rows[0]!.map((p) => `${p.style}:${p.kind ?? '-'}`))).toEqual([
      ['bar:loss', 'label:loss', 'plain:-', 'strong:-'],
      ['quiet:-', 'quiet:-', 'struck:-', 'plain:-', 'quiet:-'],
    ]);
  });

  it('draws nothing decided without rulings, and the older line keeps the whole path', () => {
    expect(draw(ONE, [], 40, 40).decided).toEqual([]);
    expect(paneOlderText(3, '/h/rulings.s.jsonl')).toBe('+3 older — /h/rulings.s.jsonl');
  });

  it.each([
    ['abcdef', 6, 'abcdef'],
    ['abcdefg', 6, 'abcde…'],
    ['⚡⚡⚡⚡', 6, '⚡⚡…'],
  ])('clips %j to %i cells: %j', (value, columns, out) => {
    expect(clip(value, columns)).toBe(out);
  });

  it.each([
    ['one two three', 7, ['one two', 'three']],
    ['abcdefghij', 4, ['abcd', 'efgh', 'ij']],
    ['  ', 5, ['']],
    ['a', 1, ['a']],
  ])('wraps %j to %i cells', (value, columns, out) => {
    expect(wrap(value, columns)).toEqual(out);
  });
});
