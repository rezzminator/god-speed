import { describe, expect, it } from 'vitest';
import { bandLayout, cells, REMINDER, titlePieces, trailAt, type BandView, type Piece, type Tone } from '../plugins/god-speed/src/band';
import { OFF, switchAnswered, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 10_000_000;
const ON: GodSpeed = { ...switchOn(OFF, 'prompt', T), requests: 3, told: 'on', hasLaw: true };
const view = (columns: number, extra: Partial<BandView> = {}): BandView => ({ columns, now: T + 12 * 60_000, frame: 0, isWorking: false, motion: true, mode: 'always', needsPlace: 'closed', ...extra });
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

  // The needs take 28 cells with the way in, 24 where the pane is up; the pill takes 21 and the lift button 10.
  const two = [{ need: 'a' }, { need: 'b' }];
  const way = [t(' ', 'sep'), t('2 need you: /god-speed board', 'strong')];
  const then = (facts: Piece[]) => [t(' · ', 'sep'), ...facts.slice(1)];
  it.each([
    [120, 'closed', [...way, ...then(on12), ...req3, ...rem], true],
    [60, 'closed', way, true],
    [59, 'closed', way, false],
    [50, 'closed', way, false],
    [69, 'closed', [...way, ...then(on12)], true],
    [68, 'closed', way, true],
    [56, 'right', [t(' ', 'sep'), t('2 need you, at the right', 'strong')], true],
    [55, 'panel', [t(' ', 'sep'), t('2 need you, in the panel', 'strong')], false],
  ] as const)('on with needs at %i columns, the pane %s: they come first and outlive the lift button', (columns, needsPlace, facts, lift) => {
    expect(bandLayout({ ...ON, needs: two }, view(columns, { needsPlace }))).toEqual({ kind: 'on', trail: '  ░▒▓', title: still, cap: true, facts, lift });
  });

  it.each([
    ['on, no room beside the pill', ON, 49, 'always', 2, '● 2 need you: /god-speed board'],
    ['indented to its last cell', OFF, 32, 'on', 2, '● 2 need you: /god-speed board'],
    ['one cell under', OFF, 31, 'on', 0, '● 2 need you: /god-speed board'],
    ['whole to its last cell', OFF, 30, 'on', 0, '● 2 need you: /god-speed board'],
    ['the count and the way in', OFF, 29, 'on', 0, '● 2: /god-speed board'],
    ['the way in to its last cell', OFF, 21, 'on', 0, '● 2: /god-speed board'],
    ['the count alone', OFF, 20, 'on', 0, '● 2 need you'],
    ['no width', OFF, 0, 'on', 0, '● 2 need you'],
    ['on, the band never drawn', ON, 120, 'never', 2, '● 2 need you: /god-speed board'],
    ['off, the band in both states', OFF, 120, 'always', 2, '● 2 need you: /god-speed board'],
  ] as const)('needs on a line of their own: %s', (_name, s, columns, mode, indent, text) => {
    expect(bandLayout({ ...s, needs: two }, view(columns, { mode }))).toEqual({ kind: 'needs', indent, text });
  });

  it('one need reads in the singular, and an end with needs open names them before its outcome', () => {
    expect(bandLayout({ ...OFF, needs: [{ need: 'a' }] }, view(80, { needsPlace: 'right' }))).toEqual({ kind: 'needs', indent: 2, text: '● 1 needs you, at the right' });
    const ended = bandLayout({ ...switchOff(ON, 'model', T, 'all 12 tests pass', 'resolved'), needs: two }, view(120, { now: T, needsPlace: 'right' }));
    expect(ended?.kind === 'outcome' ? ended.facts.map((p) => p.text).join('') : ended).toBe(' 2 need you, at the right · off · resolved just now · all 12 tests pass');
  });

  it('moves the trail only while sweeping, always five cells', () => {
    expect([0, 1, 2, 3, 4].map((f) => trailAt(f, true))).toEqual(['  ░▒▓', ' ░░▒▓', '░ ░▒▓', '  ░▒▓', '  ░▒▓']);
    expect([0, 1, 2].map((f) => trailAt(f, false))).toEqual(['  ░▒▓', '  ░▒▓', '  ░▒▓']);
    expect(bandLayout(ON, view(80, { frame: 1, isWorking: true }))).toMatchObject({ trail: ' ░░▒▓' });
    expect(bandLayout(ON, view(80, { frame: 1, isWorking: true, motion: false }))).toMatchObject({ trail: '  ░▒▓' });
  });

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
    expect(bandLayout(s, view(columns, { now: T + 2 * 60_000 }))).toEqual({ kind: 'off', indent, text });
  });

  it("names the user's lift for ten minutes, not longer", () => {
    const byUser = switchOff(ON, 'command', T);
    expect(bandLayout(byUser, view(120, { now: T + 10 * 60_000 - 1 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · lifted by you 9m ago · type god speed or /god-speed on' });
    expect(bandLayout(byUser, view(120, { now: T + 10 * 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · type god speed or /god-speed on' });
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

  it("keeps the model's outcome until the user's next prompt, however long", () => {
    expect(bandLayout(resolved, view(120, { now: T + 13 * 3_600_000 + 60_000 }))).toMatchObject({ kind: 'outcome', facts: [...off, dot, t('resolved 13h 01m ago', 'success'), dot, t('all 12 tests pass', 'plain'), ...hint] });
    expect(bandLayout(switchAnswered(resolved), view(120, { now: T + 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · type god speed or /god-speed on' });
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
