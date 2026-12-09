import { describe, expect, it } from 'vitest';
import { bandLayout, cells, titlePieces, type BandView } from '../plugins/god-speed/src/band';
import { OFF, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 10_000_000;
const ON: GodSpeed = { ...switchOn(OFF, 'prompt', T), requests: 3, due: null };
const view = (columns: number, extra: Partial<BandView> = {}): BandView => ({ columns, now: T + 12 * 60_000, frame: 0, isWorking: false, motion: true, mode: 'always', ...extra });
const still = [{ text: ' ⚡ GOD SPEED ', lit: false }];

describe('band', () => {
  it.each([
    [120, ' · on 12m · 3 requests · decides every fork, never asks', true],
    [60, ' · on 12m · 3 requests', true],
    [40, ' · on 12m', true],
    [23, '', true],
    [22, '', false],
    [10, '', false],
  ])('on at %i columns: facts %j, lift %s', (columns, facts, lift) => {
    const out = bandLayout(ON, view(columns));
    expect(out).toEqual({ kind: 'on', title: still, facts, lift });
    if (out?.kind === 'on' && columns >= 23) expect(cells(out.title.map((p) => p.text).join('') + facts) + (lift ? 9 : 0)).toBeLessThanOrEqual(columns);
  });

  const lifted = switchOff(ON, 'model', T, 'user said stop');
  it.each([
    [OFF, 120, '○ god speed off · type god speed or /god-speed on'],
    [OFF, 60, '○ god speed off · type god speed or /god-speed on'],
    [OFF, 10, '○ god spe…'],
    [lifted, 120, '○ god speed off · lifted by the model 2m ago: user said stop · type god speed or /god-speed on'],
    [lifted, 60, '○ god speed off · lifted by the model 2m ago: user said stop'],
    [lifted, 40, '○ god speed off · lifted by the model 2…'],
    [switchOff(ON, 'band', T + 2 * 60_000 - 1), 80, '○ god speed off · lifted by you just now · type god speed or /god-speed on'],
  ])('off %#: %j', (s, columns, text) => {
    expect(bandLayout(s, view(columns, { now: T + 2 * 60_000 }))).toEqual({ kind: 'off', text });
  });

  it('names the lift for ten minutes, not longer', () => {
    expect(bandLayout(lifted, view(120, { now: T + 10 * 60_000 - 1 }))).toEqual({ kind: 'off', text: '○ god speed off · lifted by the model 9m ago: user said stop · type god speed or /god-speed on' });
    expect(bandLayout(lifted, view(120, { now: T + 10 * 60_000 }))).toEqual({ kind: 'off', text: '○ god speed off · type god speed or /god-speed on' });
  });

  it.each([
    ['always', OFF, 'off'], ['on', OFF, null], ['on', ON, 'on'], ['never', ON, null],
  ] as const)('band %s draws %s', (mode, s, kind) => {
    expect(bandLayout(s, view(80, { mode }))?.kind ?? null).toBe(kind);
  });

  it('sweeps the title only while a turn runs with motion on', () => {
    expect(titlePieces(4, true)).toEqual([{ text: ' ', lit: false }, { text: '⚡ G', lit: true }, { text: 'OD SPEED ', lit: false }]);
    expect(bandLayout(ON, view(80, { frame: 4, isWorking: true, motion: false }))).toMatchObject({ title: still });
    expect(bandLayout(ON, view(80, { frame: 4, isWorking: false }))).toMatchObject({ title: still });
    expect(titlePieces(0, true)).toEqual(still);
  });
});
