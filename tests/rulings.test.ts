import { describe, expect, it } from 'vitest';
import { clip, paneLayout, RULINGS_EMPTY, rulingAdd, rulingAnswered, rulingLogged, rulingsCountText, rulingsFileBase, rulingsFileText, rulingsParse, rulingStickyFlip, type RulingsLog } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';

const NOW = Date.parse('2026-12-12T10:04:00Z');
const R1 = '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","text":"Kept the window as a fallback.","flip":"delete compact.window"}';
const R2 = '{"at":"2026-12-12T10:05:00Z","id":2,"kind":"ruling","text":"Dropped the legacy route.","flip":"answer S2 on the sticky","sticky":2}';
const A2 = '{"at":"2026-12-12T10:09:00Z","kind":"answer","ruling":2,"verdict":"flipped","outcome":"user wants it back"}';
const LOG = rulingsParse([R1, R2, A2].join('\n') + '\n');
const add = (log: RulingsLog, call: Partial<Parameters<typeof rulingAdd>[1]>) => rulingAdd(log, { isOn: true, text: 'Port 8080.', flip: 'set PORT', now: NOW, ...call });

describe('rulings', () => {
  it('reads rulings and their verdicts, skipping and counting every line that is not an entry', () => {
    expect(LOG).toEqual({ next: 3, skipped: 0, rulings: [
      { id: 1, at: '2026-12-12T10:04:00Z', text: 'Kept the window as a fallback.', flip: 'delete compact.window', state: 'live' },
      { id: 2, at: '2026-12-12T10:05:00Z', text: 'Dropped the legacy route.', flip: 'answer S2 on the sticky', sticky: 2, state: 'flipped', outcome: 'user wants it back' },
    ] });
    expect(rulingsParse('')).toEqual(RULINGS_EMPTY);
    const bad = ['{"kind":"ruling"', 'null', '7', '{"at":"x","id":0,"kind":"ruling","text":"t","flip":"f"}', R1, '{"at":"x","kind":"answer","ruling":9,"verdict":"kept","outcome":"o"}',
      '{"at":"x","kind":"answer","ruling":1,"verdict":"maybe","outcome":"o"}', '{"at":"x","id":1,"kind":"ruling","text":"dup","flip":"f"}', '{"at":"x","id":5,"kind":"ruling","text":"t","flip":"f","sticky":"S1"}'];
    expect(rulingsParse(bad.join('\n'))).toEqual({ next: 2, skipped: 8, rulings: [{ id: 1, at: '2026-12-12T10:04:00Z', text: 'Kept the window as a fallback.', flip: 'delete compact.window', state: 'live' }] });
  });

  it.each([
    ['~/.local/state/god-speed/state.json', '~/.local/state/god-speed/rulings.jsonl'],
    ['', '~/.local/state/god-speed/rulings.jsonl'],
    ['/var/gs/state', '/var/gs/rulings.jsonl'],
    ['state.json', 'rulings.jsonl'],
  ])('the log of state file %j is %s', (stateFile, base) => {
    expect(rulingsFileBase(stateFile, '~/.local/state/god-speed/state.json')).toBe(base);
  });

  it.each([
    ['', 'L\n', 'L\n'],
    ['a\n', 'L\n', 'a\nL\n'],
    ['a torn', 'L\n', 'a torn\nL\n'],
  ])('appends to %j', (before, line, after) => {
    expect(rulingsFileText(before, line)).toBe(after);
  });

  it('logs a ruling as one exact line under the next id', () => {
    const out = add(LOG, { text: '  Port 8080.  ', flip: ' set PORT ' });
    expect(out).toEqual({ id: 3, text: 'Logged R3; 3 rulings (2 live).', line: '{"at":"2026-12-12T10:04:00.000Z","id":3,"kind":"ruling","text":"Port 8080.","flip":"set PORT"}\n', next: { ...LOG, next: 4, rulings: [...LOG.rulings, { id: 3, at: '2026-12-12T10:04:00.000Z', text: 'Port 8080.', flip: 'set PORT', state: 'live' }] } });
    expect(rulingsParse([R1, R2, A2].join('\n') + '\n' + (out as { line: string }).line)).toEqual((out as { next: RulingsLog }).next);
    expect(rulingLogged(RULINGS_EMPTY, { text: 'Kept it.', flip: rulingStickyFlip(4), sticky: 4, now: NOW }).line).toBe('{"at":"2026-12-12T10:04:00.000Z","id":1,"kind":"ruling","text":"Kept it.","flip":"answer S4 on the sticky","sticky":4}\n');
  });

  it.each([
    ['a sub-agent', { agentId: 'a1' }, 'Only the main chat logs rulings; return the ruling to your parent instead.'],
    ['god speed off', { isOn: false }, 'God speed is off: put the decision in your reply instead of logging it.'],
    ['no text', { text: ' ' }, 'god_speed_ruling_add needs text: the ruling in one sentence.'],
    ['no flip', { flip: 7 }, 'god_speed_ruling_add needs flip: what the user says to reverse it.'],
    ['text past 200', { text: 'x'.repeat(201) }, 'text is over 200 characters; shorten it.'],
    ['flip past 200', { flip: 'x'.repeat(201) }, 'flip is over 200 characters; shorten it.'],
  ])('refuses %s', (_name, call, deny) => {
    expect(add(LOG, call)).toEqual({ deny });
  });

  it('takes text and flip at 200', () => {
    expect(add(RULINGS_EMPTY, { text: 'x'.repeat(200), flip: 'y'.repeat(200) })).toMatchObject({ text: 'Logged R1; 1 ruling (1 live).' });
  });

  it('answers the live ruling pinned with a sticky item, and nothing else', () => {
    const log = rulingsParse([R1, R2].join('\n'));
    expect(rulingAnswered(log, { sticky: 2, verdict: 'kept', outcome: ' user agreed ', now: NOW })).toEqual({
      text: 'R2 kept.', line: '{"at":"2026-12-12T10:04:00.000Z","kind":"answer","ruling":2,"verdict":"kept","outcome":"user agreed"}\n',
      next: { ...log, rulings: [log.rulings[0], { ...log.rulings[1], state: 'kept', outcome: 'user agreed' }] },
    });
    expect(rulingAnswered(log, { sticky: 2, verdict: 'flipped', outcome: 'x', now: NOW })?.text).toBe('R2 flipped by the user.');
    expect(rulingAnswered(log, { sticky: 9, verdict: 'kept', outcome: 'x', now: NOW })).toBeNull();
    expect(rulingAnswered(LOG, { sticky: 2, verdict: 'kept', outcome: 'x', now: NOW })).toBeNull();
  });

  it('counts rulings and the live ones', () => {
    expect(rulingsCountText(LOG)).toBe('2 rulings (1 live)');
  });

  it.each([
    ['abcdef', 6, 'abcdef'],
    ['abcdefg', 6, 'abcde…'],
    ['⚡⚡⚡⚡', 6, '⚡⚡…'],
  ])('clips %j to %i cells: %j', (text, columns, out) => {
    expect(clip(text, columns)).toBe(out);
  });

  const many = rulingsParse(Array.from({ length: 6 }, (_, i) => `{"at":"2026-12-12T10:0${i}:00Z","id":${i + 1},"kind":"ruling","text":"Ruling number ${i + 1} decided.","flip":"undo ${i + 1}"}`).join('\n'));
  const ONE: GodSpeedSticky = { next: 2, items: [{ id: 1, kind: 'thread', text: 'Key missing.', at: 1 }] };
  const S2: GodSpeedSticky = { next: 3, items: [{ id: 2, kind: 'question', text: 'Drop the route?', ruling: 'Dropped the legacy route.', at: 1 }] };
  const PINNED = rulingsParse([R1, R2].join('\n'));
  it.each([
    ['all fit, newest first, struck state named', STICKY_EMPTY, LOG, 40, 20, ['R2', 'R1'], 0],
    ['room for three of six beside one item', ONE, many, 40, 12, ['R6', 'R5', 'R4'], 3],
    ['no room still shows the newest', ONE, many, 40, 3, ['R6'], 5],
    ['exactly all six', STICKY_EMPTY, many, 40, 16, ['R6', 'R5', 'R4', 'R3', 'R2', 'R1'], 0],
    ['one row short of six', STICKY_EMPTY, many, 40, 15, ['R6', 'R5', 'R4', 'R3', 'R2'], 1],
    ['a live ruling whose item is still pinned stays with the item', S2, PINNED, 40, 20, ['R1'], 0],
    ['an answered ruling whose item id is pinned again is listed', S2, LOG, 40, 20, ['R2', 'R1'], 0],
    ['a live ruling whose item is gone is listed', STICKY_EMPTY, PINNED, 40, 20, ['R2', 'R1'], 0],
  ])('lays out the rulings: %s', (_name, sticky, log, columns, rows, keys, older) => {
    const out = paneLayout(sticky, log, { columns, rows, path: '/h/rulings.s.jsonl' });
    expect([out.rulings.map((r) => r.key), out.older]).toEqual([keys, older]);
  });

  it('cuts each row to the width and names the state', () => {
    expect(paneLayout(STICKY_EMPTY, LOG, { columns: 30, rows: 20, path: '/p' }).rulings).toEqual([
      { key: 'R2', head: '10:05Z R2 flipped by you · Dr…', flip: '  flip: answer S2 on the stic…', state: 'flipped' },
      { key: 'R1', head: '10:04Z R1 live · Kept the win…', flip: '  flip: delete compact.window', state: 'live' },
    ]);
  });
});
