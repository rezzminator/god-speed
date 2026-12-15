import { describe, expect, it } from 'vitest';
import { clip, paneLayout, RULINGS_EMPTY, rulingAdd, rulingAnswered, rulingLines, rulingLogged, rulingsCountText, rulingsFileBase, rulingsFileText, rulingsParse, type RulingsLog } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';

const NOW = Date.parse('2026-12-12T10:04:00Z');
const R1 = '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","name":"Window fallback","text":"Kept the window as a fallback.","flip":"delete compact.window"}';
const R2 = '{"at":"2026-12-12T10:05:00Z","id":2,"kind":"ruling","name":"Legacy route","text":"Dropped the legacy route.","sticky":2}';
const A2 = '{"at":"2026-12-12T10:09:00Z","kind":"answer","ruling":2,"verdict":"flipped","outcome":"user wants it back"}';
const LOG = rulingsParse([R1, R2, A2].join('\n') + '\n');
const add = (log: RulingsLog, call: Partial<Parameters<typeof rulingAdd>[1]>) => rulingAdd(log, { isOn: true, name: 'Port choice', text: 'Port 8080.', now: NOW, ...call });

describe('rulings', () => {
  it('reads rulings and their verdicts, skipping and counting every line that is not an entry', () => {
    expect(LOG).toEqual({ next: 3, skipped: 0, rulings: [
      { id: 1, at: '2026-12-12T10:04:00Z', name: 'Window fallback', text: 'Kept the window as a fallback.', state: 'live' },
      { id: 2, at: '2026-12-12T10:05:00Z', name: 'Legacy route', text: 'Dropped the legacy route.', sticky: 2, state: 'flipped', outcome: 'user wants it back' },
    ] });
    expect(rulingsParse('')).toEqual(RULINGS_EMPTY);
    const OLD = '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","text":"  Kept the 100k window behind compact.window.","flip":"delete compact.window"}';
    expect(rulingsParse(OLD).rulings).toEqual([{ id: 1, at: '2026-12-12T10:04:00Z', name: 'Kept the 100k window', text: '  Kept the 100k window behind compact.window.', state: 'live' }]);
    expect(rulingsParse('{"at":"x","id":1,"kind":"ruling","name":7,"text":"One two","flip":"f"}').rulings[0]?.name).toBe('One two');
    const bad = ['{"kind":"ruling"', 'null', '7', '{"at":"x","id":0,"kind":"ruling","name":"n","text":"t"}', R1, '{"at":"x","kind":"answer","ruling":9,"verdict":"kept","outcome":"o"}',
      '{"at":"x","kind":"answer","ruling":1,"verdict":"maybe","outcome":"o"}', '{"at":"x","id":1,"kind":"ruling","name":"n","text":"dup"}', '{"at":"x","id":5,"kind":"ruling","name":"n","text":"t","sticky":"S1"}'];
    expect(rulingsParse(bad.join('\n'))).toEqual({ next: 2, skipped: 8, rulings: [{ id: 1, at: '2026-12-12T10:04:00Z', name: 'Window fallback', text: 'Kept the window as a fallback.', state: 'live' }] });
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
    const out = add(LOG, { name: '  Port choice ', text: '  Port 8080.  ' });
    expect(out).toEqual({ id: 3, text: 'Logged R3; 3 rulings (2 live).', line: '{"at":"2026-12-12T10:04:00.000Z","id":3,"kind":"ruling","name":"Port choice","text":"Port 8080."}\n', next: { ...LOG, next: 4, rulings: [...LOG.rulings, { id: 3, at: '2026-12-12T10:04:00.000Z', name: 'Port choice', text: 'Port 8080.', state: 'live' }] } });
    expect(rulingsParse([R1, R2, A2].join('\n') + '\n' + (out as { line: string }).line)).toEqual((out as { next: RulingsLog }).next);
    expect(rulingLogged(RULINGS_EMPTY, { name: 'Kept it', text: 'Kept it.', sticky: 4, now: NOW }).line).toBe('{"at":"2026-12-12T10:04:00.000Z","id":1,"kind":"ruling","name":"Kept it","text":"Kept it.","sticky":4}\n');
  });

  it.each([
    ['a sub-agent', { agentId: 'a1' }, 'Only the main chat logs rulings; return the ruling to your parent instead.'],
    ['god speed off', { isOn: false }, 'God speed is off: put the decision in your reply instead of logging it.'],
    ['no text', { text: ' ' }, 'god_speed_ruling_add needs text: the ruling in one sentence.'],
    ['no name', { name: 7 }, "god_speed_ruling_add needs name: the ruling's short name, 4 words at most."],
    ['a name of 5 words', { name: 'a b c d e' }, 'name is over 4 words; shorten it.'],
    ['a name past 40', { name: 'x'.repeat(41) }, 'name is over 40 characters; shorten it.'],
    ['text past 200', { text: 'x'.repeat(201) }, 'text is over 200 characters; shorten it.'],
  ])('refuses %s', (_name, call, deny) => {
    expect(add(LOG, call)).toEqual({ deny });
  });

  it('takes text at 200, a name at 4 words and at 40 characters', () => {
    expect(add(RULINGS_EMPTY, { text: 'x'.repeat(200), name: 'y'.repeat(40) })).toMatchObject({ text: 'Logged R1; 1 ruling (1 live).' });
    expect(add(RULINGS_EMPTY, { name: ' a  b c d ' })).toMatchObject({ text: 'Logged R1; 1 ruling (1 live).' });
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

  it('words the live rulings for after a compaction', () => {
    expect(rulingLines(LOG, STICKY_EMPTY)).toEqual(['Rulings you took for the user that still stand; each holds until the user reverses it:\n- R1 Window fallback: Kept the window as a fallback.']);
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

  const many = rulingsParse(Array.from({ length: 6 }, (_, i) => `{"at":"2026-12-12T10:0${i}:00Z","id":${i + 1},"kind":"ruling","name":"Name ${i + 1}","text":"Ruling number ${i + 1} decided."}`).join('\n'));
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

  it('lists each ruling by number and name with its sentence beneath, cut to the width', () => {
    expect(paneLayout(STICKY_EMPTY, LOG, { columns: 30, rows: 20, path: '/p' }).rulings).toEqual([
      { key: 'R2', head: 'R2 flipped by you · Legacy ro…', text: '  Dropped the legacy route.', state: 'flipped' },
      { key: 'R1', head: 'R1 · Window fallback', text: '  Kept the window as a fallba…', state: 'live' },
    ]);
  });
});
