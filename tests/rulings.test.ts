import { describe, expect, it } from 'vitest';
import { RULINGS_EMPTY, rulingAnswered, rulingCheck, rulingLines, rulingLogged, rulingMeanwhile, rulingPinnedText, rulingsByWeight, rulingsCountText, rulingsEndLines, rulingsFileBase, rulingsFileText, rulingsParse } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';

const NOW = Date.parse('2026-12-12T10:04:00Z');
const R1 = '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","name":"Window fallback","text":"Kept the window as a fallback.","flip":"delete compact.window"}';
const R2 = '{"at":"2026-12-12T10:05:00Z","id":2,"kind":"ruling","name":"Legacy route","text":"Dropped the legacy route.","sticky":2}';
const A2 = '{"at":"2026-12-12T10:09:00Z","kind":"answer","ruling":2,"verdict":"flipped","outcome":"user wants it back"}';
const LOG = rulingsParse([R1, R2, A2].join('\n') + '\n');
const N3 = '{"at":"2026-12-12T10:06:00Z","id":3,"kind":"loss","name":"Archive reviews","asked":"clean up the activity log","did":"moved them to the archive, deleted nothing","undo":"say delete; the archive copy stays","reversal":"never"}';
const N4 = '{"at":"2026-12-12T10:07:00Z","id":4,"kind":"scope","name":"No import","asked":"export orders to CSV","did":"built the export only","undo":"say add import","reversal":"rework","sticky":5}';
const N5 = '{"at":"2026-12-12T10:08:00Z","id":5,"kind":"scope","name":"Plain export","asked":"export orders","did":"CSV only","undo":"say add JSON","reversal":"step"}';
const MIXED = rulingsParse([R1, R2, A2, N3, N4, N5].join('\n'));
const GOOD = { isOn: true, kind: 'scope', name: 'Port choice', asked: 'serve the app', did: 'served it on port 8080', undo: 'say another port', reversal: 'step' };
const check = (call: Record<string, unknown>) => rulingCheck({ ...GOOD, ...call });

describe('rulings', () => {
  it('reads legacy and structured rulings with their verdicts, skipping and counting every line that is not an entry', () => {
    expect(LOG).toEqual({ next: 3, skipped: 0, rulings: [
      { id: 1, at: '2026-12-12T10:04:00Z', name: 'Window fallback', did: 'Kept the window as a fallback.', reversal: 'step', state: 'live' },
      { id: 2, at: '2026-12-12T10:05:00Z', name: 'Legacy route', did: 'Dropped the legacy route.', reversal: 'step', sticky: 2, state: 'flipped', outcome: 'user wants it back' },
    ] });
    expect(MIXED.rulings.slice(2)).toEqual([
      { id: 3, at: '2026-12-12T10:06:00Z', name: 'Archive reviews', kind: 'loss', asked: 'clean up the activity log', did: 'moved them to the archive, deleted nothing', undo: 'say delete; the archive copy stays', reversal: 'never', state: 'live' },
      { id: 4, at: '2026-12-12T10:07:00Z', name: 'No import', kind: 'scope', asked: 'export orders to CSV', did: 'built the export only', undo: 'say add import', reversal: 'rework', sticky: 5, state: 'live' },
      { id: 5, at: '2026-12-12T10:08:00Z', name: 'Plain export', kind: 'scope', asked: 'export orders', did: 'CSV only', undo: 'say add JSON', reversal: 'step', state: 'live' },
    ]);
    expect(rulingsParse('')).toEqual(RULINGS_EMPTY);
    const OLD = '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","text":"  Kept the 100k window behind compact.window.","flip":"delete compact.window"}';
    expect(rulingsParse(OLD).rulings).toEqual([{ id: 1, at: '2026-12-12T10:04:00Z', name: 'Kept the 100k window', did: '  Kept the 100k window behind compact.window.', reversal: 'step', state: 'live' }]);
    expect(rulingsParse('{"at":"x","id":1,"kind":"ruling","name":7,"text":"One two","flip":"f"}').rulings[0]?.name).toBe('One two');
    const NEW = (extra: string) => `{"at":"x","id":7,"kind":"loss","name":"n","asked":"a","did":"d","undo":"u","reversal":"never"${extra}}`;
    const bad = ['{"kind":"ruling"', 'null', '7', '{"at":"x","id":0,"kind":"ruling","name":"n","text":"t"}', R1, '{"at":"x","kind":"answer","ruling":9,"verdict":"kept","outcome":"o"}',
      '{"at":"x","kind":"answer","ruling":1,"verdict":"maybe","outcome":"o"}', '{"at":"x","id":1,"kind":"ruling","name":"n","text":"dup"}', '{"at":"x","id":5,"kind":"ruling","name":"n","text":"t","sticky":"S1"}',
      '{"at":"x","id":8,"kind":"craft","name":"n","asked":"a","did":"d","undo":"u","reversal":"step"}', '{"at":"x","id":8,"kind":"loss","name":"n","asked":"a","did":"d","undo":"u","reversal":"maybe"}', '{"at":"x","id":8,"kind":"loss","name":"n","asked":"a","did":"d","reversal":"step"}',
      NEW(',"sticky":0')];
    expect(rulingsParse(bad.join('\n'))).toEqual({ next: 2, skipped: 12, rulings: [{ id: 1, at: '2026-12-12T10:04:00Z', name: 'Window fallback', did: 'Kept the window as a fallback.', reversal: 'step', state: 'live' }] });
    expect(rulingsParse(NEW('')).rulings.map((r) => r.id)).toEqual([7]);
  });

  it('sorts rulings never, rework, step, newest first inside a weight', () => {
    expect(rulingsByWeight(MIXED.rulings).map((r) => r.id)).toEqual([3, 4, 5, 2, 1]);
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
    const entry = { name: 'Port choice', kind: 'scope', asked: 'serve the app', did: 'served it on 8080', undo: 'say another port', reversal: 'step', now: NOW } as const;
    const out = rulingLogged(LOG, entry);
    const line = '{"at":"2026-12-12T10:04:00.000Z","id":3,"kind":"scope","name":"Port choice","asked":"serve the app","did":"served it on 8080","undo":"say another port","reversal":"step"}\n';
    expect(out).toEqual({ id: 3, text: 'Logged R3; 3 rulings (2 live).', line, next: { ...LOG, next: 4, rulings: [...LOG.rulings, { id: 3, at: '2026-12-12T10:04:00.000Z', name: 'Port choice', kind: 'scope', asked: 'serve the app', did: 'served it on 8080', undo: 'say another port', reversal: 'step', state: 'live' }] } });
    expect(rulingsParse([R1, R2, A2].join('\n') + '\n' + out.line)).toEqual(out.next);
    expect(rulingLogged(RULINGS_EMPTY, { ...entry, sticky: 4 }).line).toBe(line.replace('"id":3', '"id":1').replace('"reversal":"step"}', '"reversal":"step","sticky":4}'));
    // A legacy ruling with its answer, a new pinned ruling and the answer to it read back as the log that wrote them.
    const pinned = rulingLogged(LOG, { ...entry, sticky: 4 });
    const answered = rulingAnswered(pinned.next, { sticky: 4, verdict: 'kept', outcome: 'user agreed', now: NOW })!;
    expect(answered.next.rulings[2]).toEqual({ ...pinned.next.rulings[2], state: 'kept', outcome: 'user agreed' });
    expect(rulingsParse([R1, R2, A2].join('\n') + '\n' + pinned.line + answered.line)).toEqual(answered.next);
    expect(rulingPinnedText({ id: 3 }, 2, 1)).toBe("Logged R3 and pinned it as S2 for the user's answer; 1 on the sticky.");
  });

  const KINDS_REFUSAL = 'god_speed_ruling needs kind: scope, outward, loss, spend, unchecked, behaviour or foundation. A decision that fits none is craft: do not log it.';
  it.each([
    ['a sub-agent', { agentId: 'a1' }, 'Only the main chat logs rulings; return the ruling to your parent instead.'],
    ['god speed off', { isOn: false }, 'God speed is off: put the decision in your reply, or ask the user.'],
    ['no kind', { kind: undefined }, KINDS_REFUSAL],
    ['an unknown kind', { kind: 'craft' }, KINDS_REFUSAL],
    ['no name', { name: 7 }, "god_speed_ruling needs name: the ruling's short name, 4 words at most."],
    ['no asked', { asked: ' ' }, 'god_speed_ruling needs asked: what the user asked for or would assume, in their words.'],
    ['no did', { did: undefined }, 'god_speed_ruling needs did: what you did instead.'],
    ['no undo', { undo: '' }, 'god_speed_ruling needs undo: the one step that reverses it, or what is gone when nothing does.'],
    ['no reversal', { reversal: undefined }, 'god_speed_ruling needs reversal: step, rework or never.'],
    ['an unknown reversal', { reversal: 'maybe' }, 'god_speed_ruling needs reversal: step, rework or never.'],
    ['a name of 5 words', { name: 'a b c d e' }, 'name is over 4 words; shorten it.'],
    ['a name past 40', { name: 'x'.repeat(41) }, 'name is over 40 characters; shorten it.'],
    ['asked past 120', { asked: 'x'.repeat(121) }, 'asked is over 120 characters; shorten it.'],
    ['did past 160', { did: 'x'.repeat(161) }, 'did is over 160 characters; shorten it.'],
    ['undo past 120', { undo: 'x'.repeat(121) }, 'undo is over 120 characters; shorten it.'],
    ['a question past 300', { question: 'x'.repeat(301) }, 'question is over 300 characters; shorten it.'],
    ['a question past 300 emoji', { question: '😀'.repeat(301) }, 'question is over 300 characters; shorten it.'],
  ])('refuses %s', (_name, call, deny) => {
    expect(check(call)).toEqual({ deny });
  });

  const OK = { name: 'Port choice', kind: 'scope', asked: 'serve the app', did: 'served it on port 8080', undo: 'say another port', reversal: 'step', question: '' };
  it.each([
    ['trimmed, no question', { name: '  Port choice ', did: '  served it on port 8080  ' }, OK],
    ['every field at its limit', { name: 'y'.repeat(40), asked: 'a'.repeat(120), did: 'd'.repeat(160), undo: 'u'.repeat(120) }, { ...OK, name: 'y'.repeat(40), asked: 'a'.repeat(120), did: 'd'.repeat(160), undo: 'u'.repeat(120) }],
    ['a name at 4 words', { name: ' a  b c d ' }, { ...OK, name: 'a  b c d' }],
    ['a question at 300 emoji', { question: '😀'.repeat(300) }, { ...OK, question: '😀'.repeat(300) }],
    ['a blank question', { question: '  ' }, OK],
    ['each other kind and reversal', { kind: 'behaviour', reversal: 'never' }, { ...OK, kind: 'behaviour', reversal: 'never' }],
  ])('takes %s', (_name, call, out) => {
    expect(check(call)).toEqual(out);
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

  it('words the live rulings for after a compaction, never first, newest first', () => {
    expect(rulingLines(MIXED, STICKY_EMPTY)).toEqual(['Rulings you took for the user that still stand; each holds until the user reverses it:\n- R3 loss · Archive reviews: moved them to the archive, deleted nothing (undo: say delete; the archive copy stays)\n- R4 scope · No import: built the export only (undo: say add import)\n- R5 scope · Plain export: CSV only (undo: say add JSON)\n- R1 Window fallback: Kept the window as a fallback.']);
    expect(rulingLines(rulingsParse(R2 + '\n' + A2), STICKY_EMPTY)).toEqual([]);
  });

  it('words what an item went with meanwhile from the log, else from the item', () => {
    const item = { id: 5, kind: 'question', text: 'Build the import?', ruling: 'built the export only', at: 1 } as const;
    expect(rulingMeanwhile(MIXED, item)).toBe('built the export only; undo: say add import');
    expect(rulingMeanwhile(MIXED, { ...item, id: 9, ruling: 'went with A' })).toBe('went with A');
    expect(rulingMeanwhile(MIXED, { ...item, id: 2 })).toBe('built the export only');
    expect(rulingMeanwhile(rulingsParse(R2), { ...item, id: 2 })).toBe('Dropped the legacy route.');
    expect(rulingMeanwhile(MIXED, { ...item, id: 9, ruling: undefined })).toBeUndefined();
  });

  it.each([
    ['every ruling of a run with no since, never first', null, STICKY_EMPTY, { count: 5, lines: ['- R3 loss · Archive reviews: moved them to the archive, deleted nothing (undo: say delete; the archive copy stays)', '- R4 scope · No import: built the export only (undo: say add import)', '- R5 scope · Plain export: CSV only (undo: say add JSON)', '- R2 Legacy route: Dropped the legacy route.', '- R1 Window fallback: Kept the window as a fallback.'] }],
    ['only those at or after since', Date.parse('2026-12-12T10:07:00Z'), STICKY_EMPTY, { count: 2, lines: ['- R4 scope · No import: built the export only (undo: say add import)', '- R5 scope · Plain export: CSV only (undo: say add JSON)'] }],
    ['none past since, an older pinned item still listed', Date.parse('2026-12-12T11:00:00Z'), { next: 3, items: [{ id: 2, kind: 'question', text: 'Drop the route?', ruling: 'Dropped the legacy route.', at: 1 }] }, { count: 0, lines: ['- S2 · question: Drop the route? (meanwhile: Dropped the legacy route.)'] }],
    ['an item pinned in the run whose ruling the log lost counts', Date.parse('2026-12-12T11:00:00Z'), { next: 3, items: [{ id: 2, kind: 'question', text: 'Drop the route?', ruling: 'Dropped it.', at: Date.parse('2026-12-12T11:00:00Z') }] }, { count: 1, lines: ['- S2 · question: Drop the route? (meanwhile: Dropped it.)'] }],
    ['an old thread without a ruling, pinned in the run, does not count', Date.parse('2026-12-12T11:00:00Z'), { next: 3, items: [{ id: 2, kind: 'thread', text: 'Key missing.', at: Date.parse('2026-12-12T11:30:00Z') }] }, { count: 0, lines: ['- S2 · thread: Key missing.'] }],
  ] as const)('lists the end of the work: %s', (_name, since, sticky, out) => {
    expect(rulingsEndLines(MIXED, sticky as GodSpeedSticky, since)).toEqual(out);
  });

  it('lists a ruling pinned with an item still waiting once, on its own line', () => {
    const sticky: GodSpeedSticky = { next: 6, items: [{ id: 5, kind: 'question', text: 'Build the import?', ruling: 'built the export only', at: 1 }, { id: 3, kind: 'thread', text: 'Key missing.', at: 1 }] };
    expect(rulingsEndLines(rulingsParse([R1, N4].join('\n')), sticky, null)).toEqual({ count: 2, lines: ['- R4 scope · No import: built the export only (undo: say add import) (pinned as S5: Build the import?)', '- R1 Window fallback: Kept the window as a fallback.', '- S3 · thread: Key missing.'] });
  });

  it('counts rulings and the live ones', () => {
    expect(rulingsCountText(LOG)).toBe('2 rulings (1 live)');
    expect(rulingsCountText(MIXED)).toBe('5 rulings (4 live)');
  });
});
