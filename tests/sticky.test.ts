import { describe, expect, it } from 'vitest';
import { STICKY_EMPTY, stickyAdd, stickyHeading, stickyLines, stickyOffered, stickyRead, stickyRemove, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';

const T = 5_000;
const Q = { id: 1, kind: 'question', text: 'Keep the old route?', ruling: 'kept it behind a flag', at: T } as const;
const TH = { id: 3, kind: 'thread', text: 'The signing key is missing.', at: T + 1 } as const;
const TWO: GodSpeedSticky = { next: 4, items: [Q, TH] };
const add = (s: GodSpeedSticky, call: Partial<Parameters<typeof stickyAdd>[1]>) => stickyAdd(s, { isOn: true, kind: 'question', text: 'Which port?', ruling: undefined, now: T, ...call });

describe('sticky', () => {
  it('reads a stored sticky, and anything else as empty', () => {
    expect(stickyRead(TWO)).toEqual(TWO);
    expect(stickyRead({ next: 1, items: [] })).toEqual(STICKY_EMPTY);
    for (const bad of [undefined, null, 'x', [], { next: 1 }, { next: 1.5, items: [] }, { next: 0, items: [] }, { next: 4, items: 'x' }, { next: 4, items: [Q, { ...TH, kind: 'note' }] },
      { next: 4, items: [{ ...Q, text: 7 }] }, { next: 4, items: [{ ...Q, ruling: null }] }, { next: 4, items: [{ ...Q, id: 0 }] }, { next: 4, items: [{ ...Q, at: '1' }] }, { next: 3, items: [TH] }, { next: 4, items: [Q, { ...TH, id: 1 }] }]) {
      expect(stickyRead(bad)).toEqual(STICKY_EMPTY);
    }
  });

  it.each([
    [true, STICKY_EMPTY, true],
    [false, TWO, true],
    [false, STICKY_EMPTY, false],
  ])('offers the tools while on %s with %j: %s', (isOn, s, offered) => {
    expect(stickyOffered(isOn, s)).toBe(offered);
  });

  it('pins items under increasing ids, the ruling only when given', () => {
    const first = add(STICKY_EMPTY, { text: '  Which port?  ', ruling: ' 8080; change PORT to flip ', name: ' Port choice ' });
    expect(first).toEqual({ text: 'Pinned S1; 1 on the sticky.', next: { next: 2, items: [{ id: 1, kind: 'question', text: 'Which port?', ruling: '8080; change PORT to flip', at: T }] } });
    expect(add(TWO, { kind: 'thread', text: 'Deploy needs the user', ruling: '  ', now: T + 9 })).toEqual({ text: 'Pinned S4; 3 on the sticky.', next: { next: 5, items: [Q, TH, { id: 4, kind: 'thread', text: 'Deploy needs the user', at: T + 9 }] } });
  });

  it.each([
    ['a sub-agent', { agentId: 'a1' }, 'Only the main chat keeps the sticky; return the question to your parent instead.'],
    ['god speed off', { isOn: false }, 'God speed is off: ask the user in your reply instead of pinning it.'],
    ['a bad kind', { kind: 'note' }, 'kind is "question" or "thread".'],
    ['no text', { text: '   ' }, 'god_speed_sticky_add needs text: the question you would ask, or the open thread.'],
    ['text past 300', { text: 'x'.repeat(301) }, 'text is over 300 characters; shorten it.'],
    ['a ruling past 200', { ruling: 'x'.repeat(201) }, 'ruling is over 200 characters; shorten it.'],
    ['a ruling without a name', { ruling: 'went with it' }, "god_speed_sticky_add needs name with a ruling: the ruling's short name, 4 words at most."],
    ['a name of 5 words', { ruling: 'r', name: 'a b c d e' }, 'name is over 4 words; shorten it.'],
    ['a name past 40, no ruling', { name: 'x'.repeat(41) }, 'name is over 40 characters; shorten it.'],
  ])('refuses %s', (_name, call, deny) => {
    expect(add(TWO, call)).toEqual({ deny });
  });

  it('takes a name of 4 words, and one without a ruling', () => {
    expect(add(STICKY_EMPTY, { ruling: 'r', name: 'a b c d' })).toMatchObject({ text: 'Pinned S1; 1 on the sticky.' });
    expect(add(STICKY_EMPTY, { name: 'a b' })).toMatchObject({ text: 'Pinned S1; 1 on the sticky.' });
  });

  it('takes text at 300 and a ruling at 200, counting an emoji as one character', () => {
    expect(add(STICKY_EMPTY, { text: 'x'.repeat(300), ruling: 'y'.repeat(200), name: 'n' })).toMatchObject({ text: 'Pinned S1; 1 on the sticky.' });
    expect(add(STICKY_EMPTY, { text: '😀'.repeat(300) })).toMatchObject({ text: 'Pinned S1; 1 on the sticky.' });
    expect(add(STICKY_EMPTY, { text: '😀'.repeat(301) })).toEqual({ deny: 'text is over 300 characters; shorten it.' });
  });

  it.each([
    ['one of two', TWO, 1, { text: 'Took S1 off; 1 on the sticky.', next: { next: 4, items: [TH] } }],
    ['the last', { next: 4, items: [TH] }, 3, { text: 'Took S3 off; the sticky is empty.', next: { next: 4, items: [] } }],
    ['an unknown id', TWO, 2, { deny: 'S2 is not on the sticky; open: S1, S3.' }],
    ['a string id', TWO, 'S1', { deny: "id is an item's number, 3 for S3; open: S1, S3." }],
    ['no id', TWO, null, { deny: "id is an item's number, 3 for S3; open: S1, S3." }],
    ['a fractional id', TWO, 1.5, { deny: "id is an item's number, 3 for S3; open: S1, S3." }],
    ['any id on an empty sticky', STICKY_EMPTY, 1, { deny: 'S1 is not on the sticky; the sticky is empty.' }],
  ])('removes %s', (_name, s, id, out) => {
    expect(stickyRemove(s, { id, outcome: 'applied', verdict: 'kept' })).toEqual(out);
  });

  it.each([
    ['a sub-agent', { agentId: 'a1', outcome: 'x' }, 'Only the main chat keeps the sticky; return the question to your parent instead.'],
    ['no outcome', { outcome: ' ' }, "god_speed_sticky_remove needs an outcome: how the user's answer was applied, or why the thread closed."],
    ['an outcome past 200', { outcome: 'x'.repeat(201) }, 'outcome is over 200 characters; shorten it.'],
    ['a bad verdict', { outcome: 'x', verdict: 'maybe' }, 'verdict is "kept" or "flipped".'],
    ['no verdict on an item that carried a ruling', { outcome: 'x' }, 'S1 carried a ruling: say whether the user kept it or flipped it, verdict "kept" or "flipped".'],
  ])('refuses a removal by %s', (_name, call, deny) => {
    expect(stickyRemove(TWO, { id: 1, ...call })).toEqual({ deny });
  });

  it.each([
    ['kept', 1, 'kept'],
    ['flipped', 1, 'flipped'],
    ['a thread with no ruling and no verdict', 3, undefined],
    ['a thread with no ruling and a verdict', 3, 'kept'],
  ])('removes with a verdict: %s', (_name, id, verdict) => {
    expect(stickyRemove(TWO, { id, outcome: 'applied', verdict })).toMatchObject({ text: `Took S${id} off; 1 on the sticky.` });
  });

  it('heads each item and lists the open ones for the model, nothing when empty', () => {
    expect(stickyHeading(TH)).toBe('S3 · thread');
    expect(stickyLines(TWO)).toEqual(['Still on the sticky, waiting on the user; take each off with god_speed_sticky_remove once the user answers it:\n- S1 · question: Keep the old route? (meanwhile: kept it behind a flag)\n- S3 · thread: The signing key is missing.']);
    expect(stickyLines(STICKY_EMPTY)).toEqual([]);
  });
});
