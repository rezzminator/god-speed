import { describe, expect, it } from 'vitest';
import { STICKY_EMPTY, stickyAdd, stickyHeading, stickyLines, stickyRead, stickyRemove, waitingText, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';

const T = 5_000;
const Q = { id: 1, kind: 'question', text: 'Keep the old route?', ruling: 'kept it behind a flag', at: T } as const;
const TH = { id: 3, kind: 'thread', text: 'The signing key is missing.', at: T + 1 } as const;
const TWO: GodSpeedSticky = { next: 4, items: [Q, TH] };

describe('sticky', () => {
  it('reads a stored sticky, and anything else as empty', () => {
    expect(stickyRead(TWO)).toEqual(TWO);
    expect(stickyRead({ next: 1, items: [] })).toEqual(STICKY_EMPTY);
    for (const bad of [undefined, null, 'x', [], { next: 1 }, { next: 1.5, items: [] }, { next: 0, items: [] }, { next: 4, items: 'x' }, { next: 4, items: [Q, { ...TH, kind: 'note' }] },
      { next: 4, items: [{ ...Q, text: 7 }] }, { next: 4, items: [{ ...Q, ruling: null }] }, { next: 4, items: [{ ...Q, id: 0 }] }, { next: 4, items: [{ ...Q, at: '1' }] }, { next: 3, items: [TH] }, { next: 4, items: [Q, { ...TH, id: 1 }] }]) {
      expect(stickyRead(bad)).toEqual(STICKY_EMPTY);
    }
  });

  it('pins a question with its ruling under the next id', () => {
    expect(stickyAdd(STICKY_EMPTY, { question: 'Which port?', ruling: '8080; change PORT to flip', now: T })).toEqual({ item: { id: 1, kind: 'question', text: 'Which port?', ruling: '8080; change PORT to flip', at: T }, next: { next: 2, items: [{ id: 1, kind: 'question', text: 'Which port?', ruling: '8080; change PORT to flip', at: T }] } });
    expect(stickyAdd(TWO, { question: 'Deploy now?', ruling: 'waited', now: T + 9 }).next).toEqual({ next: 5, items: [Q, TH, { id: 4, kind: 'question', text: 'Deploy now?', ruling: 'waited', at: T + 9 }] });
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
    ['no outcome', { outcome: ' ' }, "god_speed_answer needs an outcome: how the user's answer was applied, or why the thread closed."],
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

  it.each([
    [0, 0, 'Nothing waits on you'], [1, 0, '1 needs you'], [2, 0, '2 need you'], [0, 1, '1 to review'], [2, 9, '2 need you · 9 to review'],
  ])('words %i waiting and %i to review as %j', (needing, toReview, text) => {
    expect(waitingText({ needing, toReview })).toBe(text);
  });

  it('heads each item and lists the open ones for the model, nothing when empty', () => {
    expect(stickyHeading(TH)).toBe('S3 · thread');
    expect(stickyLines(TWO)).toEqual(['Still on the sticky, waiting on the user; take each off with god_speed_answer once the user answers it:\n- S1 · question: Keep the old route? (meanwhile: kept it behind a flag)\n- S3 · thread: The signing key is missing.']);
    expect(stickyLines(STICKY_EMPTY)).toEqual([]);
  });
});
