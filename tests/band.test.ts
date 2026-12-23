import { describe, expect, it } from 'vitest';
import { bandLayout, cells, REMINDER, titlePieces, trailAt, type BandView, type Piece, type Tone } from '../plugins/god-speed/src/band';
import { OFF, switchAnswered, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 10_000_000;
const ON: GodSpeed = { ...switchOn(OFF, 'prompt', T), requests: 3, told: 'on', hasLaw: true };
const view = (columns: number, extra: Partial<BandView> = {}): BandView => ({ columns, now: T + 12 * 60_000, frame: 0, isWorking: false, motion: true, mode: 'always', needing: 0, toReview: 0, isPaneShown: false, ...extra });
const still = [{ text: ' ↯ GOD SPEED ', lit: false }];

describe('band', () => {
  const t = (text: string, tone: Tone): Piece => ({ text, tone });
  const on12 = [t(' ', 'sep'), t('on 12m', 'strong')];
  const req3 = [t(' · ', 'sep'), t('3 requests', 'plain')];
  const rem = [t(' · ', 'sep'), t(REMINDER, 'quiet')];
  it.each([
    [120, [...on12, ...req3, ...rem], true, true],
    [60, [...on12, ...req3], true, true],
    [40, on12, true, true],
    [31, [], true, true],
    [30, [], false, true],
    [21, [], false, true],
    [20, [], false, false],
  ])('on at %i columns: facts %j, lift %s', (columns, facts, lift, head) => {
    const out = bandLayout(ON, view(columns));
    expect(out).toEqual({ kind: 'on', trail: head ? '  ░▒▓' : '', title: still, cap: head, facts, lift });
    if (out?.kind === 'on' && columns >= 21) expect(cells(out.trail + out.title.map((p) => p.text).join('') + '▓▒░' + out.facts.map((p) => p.text).join('')) + (lift ? 10 : 0)).toBeLessThanOrEqual(columns);
  });

  const press = (text: string): Piece => ({ text, tone: 'strong', isPane: true });
  const need2 = [t(' · ', 'sep'), press('2 need you')], review3 = [t(' · ', 'sep'), press('3 to review')];
  it.each([
    [120, 2, 0, [...on12, ...need2, ...req3, ...rem]],
    [120, 0, 3, [...on12, ...review3, ...req3, ...rem]],
    [120, 2, 3, [...on12, ...need2, ...review3, ...req3, ...rem]],
    [65, 2, 3, [...on12, ...need2, ...review3]],
    [64, 2, 3, [...on12, ...need2]],
    [51, 2, 3, [...on12, ...need2]],
    [50, 2, 3, on12],
  ])('on at %i columns with %i waiting and %i to review: facts %j', (columns, needing, toReview, facts) => {
    expect(bandLayout(ON, view(columns, { needing, toReview }))).toEqual({ kind: 'on', trail: '  ░▒▓', title: still, cap: true, facts, lift: true });
  });

  const HINT = ' · type god speed or /god-speed on', LEAD = '↯ god speed · ', OPEN = ' · press to open';
  it.each([
    ['always', 120, 1, 0, false, { indent: 2, text: `○ god speed off${HINT}`, lead: ' · ', waiting: '1 needs you', hint: '' }],
    ['always', 65, 1, 0, false, { indent: 2, text: `○ god speed off${HINT}`, lead: ' · ', waiting: '1 needs you', hint: '' }],
    ['always', 64, 1, 0, false, { indent: 2, text: '○ god speed off', lead: ' · ', waiting: '1 needs you', hint: '' }],
    ['always', 120, 1, 0, true, { indent: 2, text: `○ god speed off${HINT}`, lead: '', waiting: '', hint: '' }],
    ['always', 120, 0, 3, false, { indent: 2, text: `○ god speed off${HINT}`, lead: ' · ', waiting: '3 to review', hint: '' }],
    ['always', 120, 0, 0, false, { indent: 2, text: `○ god speed off${HINT}`, lead: '', waiting: '', hint: '' }],
    ['on', 120, 1, 5, false, { indent: 2, text: '', lead: LEAD, waiting: '1 needs you · 5 to review', hint: OPEN }],
    ['on', 57, 1, 5, false, { indent: 2, text: '', lead: LEAD, waiting: '1 needs you · 5 to review', hint: OPEN }],
    ['on', 56, 1, 5, false, { indent: 2, text: '', lead: LEAD, waiting: '1 needs you · 5 to review', hint: '' }],
    ['on', 41, 1, 5, false, { indent: 2, text: '', lead: LEAD, waiting: '1 needs you · 5 to review', hint: '' }],
    ['on', 40, 1, 5, false, { indent: 2, text: '', lead: '', waiting: '1 needs you · 5 to review', hint: '' }],
    ['on', 120, 1, 5, true, null],
    ['on', 120, 0, 5, false, { indent: 2, text: '', lead: LEAD, waiting: '5 to review', hint: OPEN }],
    ['on', 40, 0, 5, false, { indent: 2, text: '', lead: LEAD, waiting: '5 to review', hint: '' }],
    ['on', 120, 0, 5, true, null],
    ['on', 120, 0, 0, false, null],
    ['never', 120, 1, 5, false, null],
  ] as const)('off under %s at %i columns, %i waiting and %i to review, the pane shown %s', (mode, columns, needing, toReview, isPaneShown, out) => {
    expect(bandLayout(OFF, view(columns, { mode, needing, toReview, isPaneShown }))).toEqual(out === null ? null : { kind: 'off', ...out });
  });

  it('moves the trail only while sweeping, always five cells', () => {
    expect([0, 1, 2, 3, 4].map((f) => trailAt(f, true))).toEqual(['  ░▒▓', ' ░░▒▓', '░ ░▒▓', '  ░▒▓', '  ░▒▓']);
    expect([0, 1, 2].map((f) => trailAt(f, false))).toEqual(['  ░▒▓', '  ░▒▓', '  ░▒▓']);
    expect(bandLayout(ON, view(80, { frame: 1, isWorking: true }))).toMatchObject({ trail: ' ░░▒▓' });
    expect(bandLayout(ON, view(80, { frame: 1, isWorking: true, motion: false }))).toMatchObject({ trail: '  ░▒▓' });
  });

  const quiet = { lead: '', waiting: '', hint: '' };
  const lifted = switchOff(ON, 'model', T, 'user said stop', 'lifted');
  const resolved = switchOff(ON, 'model', T, 'all 12 tests pass', 'resolved');
  const blocked = switchOff(ON, 'model', T, 'needs the signing key', 'blocked');
  it.each([
    [OFF, 120, '○ god speed off · type god speed or /god-speed on', 2],
    [OFF, 60, '○ god speed off · type god speed or /god-speed on', 2],
    [OFF, 10, '○ god spe…', 0],
    [switchAnswered(resolved), 120, '○ god speed off · type god speed or /god-speed on', 2],
    [switchOff(ON, 'band', T + 2 * 60_000 - 1), 80, '○ god speed off · lifted by you just now · type god speed or /god-speed on', 2],
  ] as const)('off %#: %j', (s, columns, text, indent) => {
    expect(bandLayout(s, view(columns, { now: T + 2 * 60_000 }))).toEqual({ kind: 'off', indent, text, ...quiet });
  });

  it("names the user's lift for ten minutes, not longer", () => {
    const byUser = switchOff(ON, 'command', T);
    expect(bandLayout(byUser, view(120, { now: T + 10 * 60_000 - 1 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · lifted by you 9m ago · type god speed or /god-speed on', ...quiet });
    expect(bandLayout(byUser, view(120, { now: T + 10 * 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · type god speed or /god-speed on', ...quiet });
  });

  const off = [t(' ', 'sep'), t('off', 'strong')];
  const dot = t(' · ', 'sep');
  const hint = [dot, t('type god speed or /god-speed on', 'quiet')];
  const done = [dot, t('resolved 2m ago', 'success')];
  it.each([
    [resolved, 120, [...off, ...done, dot, t('all 12 tests pass', 'plain'), ...hint], true],
    [resolved, 97, [...off, ...done, dot, t('all 12 tests pass', 'plain'), ...hint], true],
    [resolved, 96, [...off, ...done, dot, t('all 12 tests pass', 'plain')], true],
    [resolved, 63, [...off, ...done, dot, t('all 12 tests pass', 'plain')], true],
    [resolved, 62, [...off, ...done, dot, t('all 12 tests pa…', 'plain')], true],
    [resolved, 54, [...off, ...done, dot, t('all 12 …', 'plain')], true],
    [resolved, 53, [...off, ...done], true],
    [resolved, 43, [...off, ...done], true],
    [resolved, 42, off, true],
    [resolved, 25, off, true],
    [resolved, 24, [], true],
    [resolved, 21, [], true],
    [resolved, 20, [], false],
    [blocked, 120, [...off, dot, t('blocked 2m ago', 'error'), dot, t('needs the signing key', 'plain'), ...hint], true],
    [lifted, 120, [...off, dot, t('lifted on your word 2m ago', 'strong'), dot, t('user said stop', 'plain'), ...hint], true],
    [switchOff(ON, 'model', T, 'asked what it means', 'not-an-order'), 120, [...off, dot, t('no order given 2m ago', 'strong'), dot, t('asked what it means', 'plain'), ...hint], true],
    [{ ...resolved, status: null }, 120, [...off, dot, t('lifted by the model 2m ago', 'strong'), dot, t('all 12 tests pass', 'plain'), ...hint], true],
    [{ ...resolved, reason: null }, 120, [...off, ...done, ...hint], true],
  ] as const)("the model's outcome keeps the pill, %#: %j at %i columns", (s, columns, facts, head) => {
    const out = bandLayout(s, view(columns, { now: T + 2 * 60_000, frame: 4, isWorking: true }));
    expect(out).toEqual({ kind: 'outcome', trail: head ? '  ░▒▓' : '', title: still, cap: head, facts });
    if (out?.kind === 'outcome' && head) expect(cells(out.trail + out.title.map((p) => p.text).join('') + '▓▒░' + out.facts.map((p) => p.text).join(''))).toBeLessThanOrEqual(columns);
  });

  it('puts what waits on the person before the outcome reason', () => {
    expect(bandLayout(resolved, view(120, { now: T + 2 * 60_000, needing: 2, toReview: 3 }))).toMatchObject({ kind: 'outcome', facts: [...off, ...done, ...need2, ...review3, dot, t('all 12 tests pass', 'plain')] });
  });

  it("keeps the model's outcome until the user's next prompt, however long", () => {
    expect(bandLayout(resolved, view(120, { now: T + 13 * 3_600_000 + 60_000 }))).toMatchObject({ kind: 'outcome', facts: [...off, dot, t('resolved 13h 01m ago', 'success'), dot, t('all 12 tests pass', 'plain'), ...hint] });
    expect(bandLayout(switchAnswered(resolved), view(120, { now: T + 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · type god speed or /god-speed on', ...quiet });
  });

  it.each([
    ['always', OFF, 'off'], ['on', OFF, null], ['on', ON, 'on'], ['never', ON, null],
    ['on', resolved, 'outcome'], ['always', resolved, 'outcome'], ['on', switchAnswered(resolved), null], ['on', switchOff(ON, 'band', T), null], ['never', resolved, null],
  ] as const)('band %s draws %s', (mode, s, kind) => {
    expect(bandLayout(s, view(80, { mode }))?.kind ?? null).toBe(kind);
  });

  it('sweeps the title only while a turn runs with motion on', () => {
    expect(titlePieces(4, true)).toEqual([{ text: ' ', lit: false }, { text: '↯ G', lit: true }, { text: 'OD SPEED ', lit: false }]);
    expect(bandLayout(ON, view(80, { frame: 4, isWorking: true, motion: false }))).toMatchObject({ title: still });
    expect(bandLayout(ON, view(80, { frame: 4, isWorking: false }))).toMatchObject({ title: still });
    expect(titlePieces(0, true)).toEqual(still);
  });
});
