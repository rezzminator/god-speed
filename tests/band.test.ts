import { describe, expect, it } from 'vitest';
import { bandLayout, cells, REMINDER, titlePieces, trailAt, type BandView, type Piece, type Tone } from '../plugins/god-speed/src/band';
import { OFF, switchAnswered, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 10_000_000;
const ON: GodSpeed = { ...switchOn(OFF, 'prompt', T), requests: 3, told: 'on', hasLaw: true };
const view = (columns: number, extra: Partial<BandView> = {}): BandView => ({ columns, now: T + 12 * 60_000, frame: 0, isWorking: false, motion: true, mode: 'always', sticky: 0, rulings: '', ...extra });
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
    [29, [], true, true],
    [28, [], false, true],
    [19, [], false, true],
    [18, [], false, false],
  ])('on at %i columns: facts %j, lift %s', (columns, facts, lift, head) => {
    const out = bandLayout(ON, view(columns));
    expect(out).toEqual({ kind: 'on', trail: head ? '  ░▒▓' : '', title: still, cap: head, facts, lift });
    if (out?.kind === 'on' && columns >= 19) expect(cells(out.trail + out.title.map((p) => p.text).join('') + '▌' + out.facts.map((p) => p.text).join('')) + (lift ? 10 : 0)).toBeLessThanOrEqual(columns);
  });

  const pin2 = [t(' · ', 'sep'), t('2 on the sticky', 'strong')];
  it.each([
    [120, [...on12, ...pin2, ...req3, ...rem]],
    [60, [...on12, ...pin2]],
    [54, [...on12, ...pin2]],
    [53, on12],
  ])('on with two on the sticky at %i columns: facts %j', (columns, facts) => {
    expect(bandLayout(ON, view(columns, { sticky: 2 }))).toEqual({ kind: 'on', trail: '  ░▒▓', title: still, cap: true, facts, lift: true });
  });

  const rul = [t(' · ', 'sep'), t('5 rulings (3 live)', 'strong')];
  it.each([
    [120, 2, [...on12, ...pin2, ...rul, ...req3]],
    [120, 0, [...on12, ...rul, ...req3, ...rem]],
    [75, 2, [...on12, ...pin2, ...rul]],
    [74, 2, [...on12, ...pin2]],
  ])('on with rulings at %i columns and %i on the sticky: facts %j', (columns, sticky, facts) => {
    expect(bandLayout(ON, view(columns, { sticky, rulings: '5 rulings (3 live)' }))).toEqual({ kind: 'on', trail: '  ░▒▓', title: still, cap: true, facts, lift: true });
  });

  it('the off row never names the sticky', () => {
    expect(bandLayout(OFF, view(120, { sticky: 2, rulings: '1 ruling (1 live)' }))).toEqual(bandLayout(OFF, view(120)));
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
    [OFF, 120, '○ god speed off · type god speed or /god-speed on', 2, 'dim'],
    [OFF, 60, '○ god speed off · type god speed or /god-speed on', 2, 'dim'],
    [OFF, 10, '○ god spe…', 0, 'dim'],
    [resolved, 120, '○ god speed off · resolved 2m ago: all 12 tests pass · type god speed or /god-speed on', 2, 'success'],
    [resolved, 54, '○ god speed off · resolved 2m ago: all 12 tests pass', 2, 'success'],
    [resolved, 53, '○ god speed off · resolved 2m ago: all 12 tests pa…', 2, 'success'],
    [resolved, 30, '○ god speed off · resolved …', 2, 'success'],
    [blocked, 120, '○ god speed off · blocked 2m ago: needs the signing key · type god speed or /god-speed on', 2, 'error'],
    [lifted, 120, '○ god speed off · lifted on your word 2m ago: user said stop · type god speed or /god-speed on', 2, 'plain'],
    [switchOff(ON, 'model', T, 'asked what it means', 'not-an-order'), 120, '○ god speed off · no order given 2m ago: asked what it means · type god speed or /god-speed on', 2, 'plain'],
    [{ ...resolved, status: null }, 120, '○ god speed off · lifted by the model 2m ago: all 12 tests pass · type god speed or /god-speed on', 2, 'plain'],
    [switchOff(ON, 'band', T + 2 * 60_000 - 1), 80, '○ god speed off · lifted by you just now · type god speed or /god-speed on', 2, 'dim'],
  ] as const)('off %#: %j', (s, columns, text, indent, tone) => {
    expect(bandLayout(s, view(columns, { now: T + 2 * 60_000 }))).toEqual({ kind: 'off', indent, text, tone });
  });

  it("names the user's lift for ten minutes, not longer", () => {
    const byUser = switchOff(ON, 'command', T);
    expect(bandLayout(byUser, view(120, { now: T + 10 * 60_000 - 1 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · lifted by you 9m ago · type god speed or /god-speed on', tone: 'dim' });
    expect(bandLayout(byUser, view(120, { now: T + 10 * 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · type god speed or /god-speed on', tone: 'dim' });
  });

  it("keeps the model's outcome until the user's next prompt, however long", () => {
    expect(bandLayout(resolved, view(120, { now: T + 13 * 3_600_000 + 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · resolved 13h 01m ago: all 12 tests pass · type god speed or /god-speed on', tone: 'success' });
    expect(bandLayout(switchAnswered(resolved), view(120, { now: T + 60_000 }))).toEqual({ kind: 'off', indent: 2, text: '○ god speed off · type god speed or /god-speed on', tone: 'dim' });
  });

  it.each([
    ['always', OFF, 'off'], ['on', OFF, null], ['on', ON, 'on'], ['never', ON, null],
    ['on', resolved, 'off'], ['on', switchAnswered(resolved), null], ['on', switchOff(ON, 'band', T), null], ['never', resolved, null],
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
