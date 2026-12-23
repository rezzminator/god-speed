import { describe, expect, it } from 'vitest';
import { densityFor, paneFoldKey, paneTree, SETTLED_KEY, type PaneView } from '../plugins/god-speed/src/pane';
import type { Ruling, RulingsLog } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';
import { buttonsOf, linesOf } from '../plugins/god-speed/tests/lines';

const NOW = Date.parse('2026-12-12T10:04:00Z');
const ruling = (id: number, name: string, extra: Partial<Ruling> = {}): Ruling => ({ id, at: '2026-12-12T10:04:00Z', name, kind: 'scope', asked: 'a', did: `${name} done`, undo: 'u', reversal: 'step', state: 'live', ...extra });
const logOf = (...rulings: Ruling[]): RulingsLog => ({ rulings, next: rulings.length + 1, skipped: 0 });
const view = (extra: Partial<PaneView> = {}): PaneView => ({ columns: 30, rows: 100, now: NOW, opened: new Set(), ...extra });
const RULE = '─'.repeat(30);
/** A closed row at 30 columns. */
const closed = (name: string, mark: string) => `▌ ${name}${' '.repeat(30 - 2 - name.length - mark.length)}${mark}`;

describe('pane', () => {
  const pinned: GodSpeedSticky = { next: 4, items: [{ id: 1, kind: 'question', text: 'First?', ruling: 'One done', at: 1 }, { id: 2, kind: 'question', text: 'Second?', ruling: 'gone', at: 2 }, { id: 3, kind: 'question', text: 'Third?', ruling: 'Three done', at: 3 }] };
  const LOG = logOf(ruling(1, 'One', { sticky: 1 }), ruling(2, 'Two'), ruling(3, 'Three', { sticky: 3, reversal: 'never' }), ruling(4, 'Four', { reversal: 'rework' }), ruling(5, 'Five', { state: 'kept' }), ruling(6, 'Six'));

  it('puts what needs the person first as open cards, then what to review, hardest to undo on top, the settled behind one line', () => {
    const tree = paneTree(pinned, LOG, view());
    expect(linesOf(tree)).toEqual([
      '3 need you · 3 to review', RULE,
      '│ ThreeR3', '│ scope · just now · cannot be undone', '│ Third?', '│ you askeda', '│ you gotThree done', '│ now goneu', '│ [ keep ]  [ answer ]',
      '│ Second?', '│ gone', '│ [ answer ]',
      '│ OneR1', '│ scope · just now', '│ First?', '│ you askeda', '│ you gotOne done', '│ to undou', '│ [ keep ]  [ undo ]  [ answer ]',
      closed('Four', 'costly to undo'), '  Four done', RULE, closed('Six', 'scope'), '  Six done', RULE, closed('Two', 'scope'), '  Two done', RULE,
      '[ keep all 3 ]', '▸ 1 settled', '[ Reset ]',
    ]);
    const presses = buttonsOf(tree, (b) => b.press);
    expect([presses.get('pane:keep-all'), presses.get('pane:answer:S2'), presses.get(SETTLED_KEY)]).toEqual([{ do: 'keep', ids: [4, 6, 2] }, { do: 'answer', item: 2 }, { do: 'fold', key: SETTLED_KEY }]);
  });

  it('opens the rows the person pressed, and the settled ones', () => {
    const opened = new Set([paneFoldKey(ruling(6, 'Six')), SETTLED_KEY]);
    expect(linesOf(paneTree(STICKY_EMPTY, logOf(ruling(2, 'Two'), ruling(5, 'Five', { state: 'kept' }), ruling(6, 'Six')), view({ opened })))).toEqual([
      '2 to review', RULE,
      '│ SixR6', '│ scope · just now', '│ you askeda', '│ you gotSix done', '│ to undou', '│ [ keep ]  [ undo ]  [ dismiss ]', RULE, closed('Two', 'scope'), '  Two done', RULE,
      '[ keep all 2 ]', '▾ 1 settled', closed('Five', '✓ kept'), '[ Reset ]',
    ]);
  });

  it('says when nothing waits, and offers no keep-all for a single decision', () => {
    expect(linesOf(paneTree(STICKY_EMPTY, logOf(ruling(5, 'Five', { state: 'flipped' })), view()))).toEqual(['Nothing waits on you', RULE, '▸ 1 settled', '[ Reset ]']);
    expect(linesOf(paneTree(STICKY_EMPTY, logOf(ruling(2, 'Two')), view()))).toEqual(['1 to review', RULE, closed('Two', 'scope'), '  Two done', '[ Reset ]']);
  });

  it('offers Reset only over something the model wrote, its label asking again once armed', () => {
    const last = (sticky: GodSpeedSticky, log: RulingsLog, extra: Partial<PaneView> = {}) => linesOf(paneTree(sticky, log, view(extra))).at(-1);
    expect(last(STICKY_EMPTY, logOf())).toBe(RULE);
    expect(last(pinned, logOf())).toBe('[ Reset ]');
    expect(last(STICKY_EMPTY, logOf(ruling(2, 'Two')), { isResetArmed: true })).toBe('[ Clear all? press again ]');
    expect(buttonsOf(paneTree(pinned, LOG, view()), (b) => b.press).get('pane:reset')).toEqual({ do: 'reset' });
  });

  it.each([[12, true, true], [11, true, false], [8, true, false], [7, false, false], [1, false, false]])('three closed rows and one open card in %i rows: peek %s, rules %s', (room, peek, rules) => {
    // Three titles, a peek row each, an open card of two rows, a rule after each of the four.
    expect(densityFor(room, [1, 1, 1], 2, 1)).toEqual({ peek, rules });
  });

  it('drops the rules, then what each decision did, as rows run short', () => {
    const three = logOf(ruling(1, 'One'), ruling(2, 'Two'), ruling(3, 'Three'));
    const at = (rows: number) => linesOf(paneTree(STICKY_EMPTY, three, view({ rows })));
    // Beside the three decisions: the head, its rule, keep all and Reset.
    expect(at(13)).toEqual(['3 to review', RULE, closed('Three', 'scope'), '  Three done', RULE, closed('Two', 'scope'), '  Two done', RULE, closed('One', 'scope'), '  One done', RULE, '[ keep all 3 ]', '[ Reset ]']);
    expect(at(12)).toEqual(['3 to review', RULE, closed('Three', 'scope'), '  Three done', closed('Two', 'scope'), '  Two done', closed('One', 'scope'), '  One done', '[ keep all 3 ]', '[ Reset ]']);
    expect(at(9)).toEqual(['3 to review', RULE, closed('Three', 'scope'), closed('Two', 'scope'), closed('One', 'scope'), '[ keep all 3 ]', '[ Reset ]']);
    // A pinned question the log does not hold takes its two lines, its answer button and its border.
    const loose: GodSpeedSticky = { next: 2, items: [{ id: 1, kind: 'question', text: 'Which?', ruling: 'gone', at: 1 }] };
    const rules = (rows: number) => linesOf(paneTree(loose, three, view({ rows }))).filter((line) => line === RULE).length;
    expect([rules(18), rules(17)]).toEqual([4, 1]);
  });
});
