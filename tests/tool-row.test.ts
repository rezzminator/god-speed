import { describe, expect, it } from 'vitest';
import { KIND_TONE } from '../plugins/god-speed/src/card';
import { RULINGS_EMPTY, type Ruling, type RulingsLog } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';
import { callRow, isResultDrawn, outputText, type CallProps } from '../plugins/god-speed/src/tool-row';
import { buttonsOf, linesOf } from '../plugins/god-speed/tests/lines';

const AT = '2026-12-12T10:04:00Z', NOW = Date.parse(AT) + 5 * 60_000;
const FIELDS = { kind: 'scope', name: 'Export only', asked: 'export and import', did: 'the import is not built', undo: 'build it too', reversal: 'step' } as const;
const R4: Ruling = { id: 4, at: AT, ...FIELDS, state: 'live' };
const R5: Ruling = { id: 5, at: AT, ...FIELDS, name: 'Port 8080', sticky: 2, state: 'live' };
const R6: Ruling = { id: 6, at: AT, ...FIELDS, name: 'Old route gone', state: 'flipped' };
const logOf = (...rulings: Ruling[]): RulingsLog => ({ rulings, next: 9, skipped: 0 });
const PIN: GodSpeedSticky = { next: 3, items: [{ id: 2, kind: 'question', text: 'Which port?', ruling: 'x', at: 1 }] };
const call = (name: string, input: unknown, output?: unknown, extra: Partial<CallProps> = {}): CallProps => ({ tool_use_id: 'c1', tool: `mcp__god-speed__god_speed_${name}`, input, output, isErrored: false, ...extra });
const draw = (p: CallProps, log: RulingsLog = RULINGS_EMPTY, sticky: GodSpeedSticky = STICKY_EMPTY, opened: string[] = []) => callRow(p, log, sticky, { columns: 60, now: NOW, opened: new Set(opened) });
const closed = (name: string, mark: string) => `▌ ${name}${' '.repeat(54 - 2 - name.length - mark.length)}${mark}`;

describe('tool row', () => {
  it.each([
    ['a string', 'done', 'done'], ['text blocks', [{ type: 'text', text: 'a' }, { type: 'image' }, { type: 'text', text: 'b' }], 'a\nb'], ['content blocks', { content: [{ text: 'c' }] }, 'c'],
    ['content text', { content: 'd' }, 'd'], ['nothing', undefined, undefined], ['no text', [{ type: 'image' }], undefined], ['a number', 7, undefined],
  ])('reads the output of %s', (_what, output, out) => {
    expect(outputText(output)).toBe(out);
  });

  it.each([
    ['logged', R4, STICKY_EMPTY, {}, ['● Decided for you · Export only', '  ⎿  the import is not built']],
    ['kept', { ...R4, state: 'kept' }, STICKY_EMPTY, {}, ['● You kept · Export only', '  ⎿  the import is not built']],
    ['undone', { ...R4, state: 'flipped' }, STICKY_EMPTY, {}, ['● You undid · Export only', '  ⎿  the import is not built']],
    ['its question waiting', { ...R4, sticky: 2 }, PIN, { question: 'Which port?' }, ['● Needs you · Export only', '  ⎿  Which port?', 'the import is not built']],
    ['its question answered away', { ...R4, sticky: 1 }, PIN, { question: 'Which port?' }, ['● Decided for you · Export only', '  ⎿  the import is not built']],
    ['another of that number in the log', { ...R4, name: 'Other', state: 'kept' }, STICKY_EMPTY, {}, ['● Decided for you · Export only', '  ⎿  the import is not built']],
  ] as const)('a ruling %s', (_what, r, sticky, extra, lines) => {
    const row = draw(call('ruling', { ...FIELDS, ...extra }, 'Logged R4; 1 ruling (1 live).'), logOf(r as Ruling), sticky as GodSpeedSticky);
    expect(linesOf(row)).toEqual(lines);
    expect(buttonsOf(row, (b) => b.press)).toEqual(new Map([['call:c1', { do: 'fold', key: 'call:c1' }]]));
    expect((row!.children![0] as { children: { props: unknown }[] }).children[0]!.props).toEqual({ color: KIND_TONE.scope });
  });

  it('opens a ruling to its card, answerable only where the log holds it', () => {
    const p = call('ruling', FIELDS, 'Logged R4; 1 ruling (1 live).');
    const card = ['│ scope · 5m ago', '│ you askedexport and import', '│ you gotthe import is not built', '│ to undobuild it too'];
    expect(linesOf(draw(p, logOf(R4), STICKY_EMPTY, ['call:c1']))).toEqual(['● Decided for you', '     │ Export onlyR4', ...card, '│ [ keep ]  [ undo ]  [ dismiss ]']);
    expect(linesOf(draw(p, RULINGS_EMPTY, STICKY_EMPTY, ['call:c1']))).toEqual(['● Decided for you', '     │ Export only', '│ scope', ...card.slice(1), '│ [ dismiss ]']);
  });

  const END = ['God speed is off. Write the report now.', '- R4 scope · Export only: x (undo: y)', '- R5 scope · Port 8080: x (undo: y) (pinned as S2: Which port?)', '- R6 scope · Old route gone: x', '- R8 scope · Lost: x', '- S7 · thread: Key missing.'].join('\n');
  const FULL = logOf(R4, R5, R6, { ...R4, id: 7, name: 'Of another run' });
  it('the end is a receipt: what waits first, then to review, then settled, then what is not in the log', () => {
    const row = draw(call('off', { status: 'resolved', reason: '214 tests pass' }, END), FULL, PIN);
    expect(linesOf(row)).toEqual(['● God speed ended · resolved', '  ⎿  214 tests pass', '4 decisions taken for you · 1 needs you · 1 to review', closed('Port 8080', 'needs you'), closed('Export only', 'scope'), closed('Old route gone', '↺ undone'), '1 more in the full view (ctrl+o)', 'still open: Key missing.']);
    expect([...buttonsOf(row, (b) => b.press).keys()]).toEqual(['call:c1:R5', 'call:c1:R4', 'call:c1:R6']);
  });

  it('draws nothing the user cleared as waiting, answerable or still open', () => {
    const log: RulingsLog = { ...logOf(), reset: { rulings: [R4], items: [2, 7], untold: { rulings: [], items: [] } } };
    const logged = call('ruling', { ...FIELDS, question: 'Which port?' }, 'Logged R4; 1 ruling (1 live).');
    expect(linesOf(draw(logged, log))).toEqual(['● You cleared · Export only', '  ⎿  the import is not built']);
    expect(linesOf(draw(logged, log, STICKY_EMPTY, ['call:c1']))).toEqual(['● You cleared', '     │ Export only', '│ scope · 5m ago', '│ you askedexport and import', '│ you gotthe import is not built', '│ to undobuild it too', '│ [ dismiss ]']);
    // Pinned while its ruling could not be logged.
    expect(linesOf(draw(call('ruling', { ...FIELDS, question: 'Which port?' }, 'Pinned S7; 1 on the sticky.'), log))).toEqual(['● You cleared · Export only', '  ⎿  the import is not built']);
    const end = draw(call('off', { status: 'resolved', reason: 'done' }, '- R4 a\n- S7 · thread: Key missing.'), log);
    expect(linesOf(end)).toEqual(['● God speed ended · resolved', '  ⎿  done']);
  });

  it('keeps every decision left to review by one press, and opens one in its place', () => {
    const row = draw(call('off', { status: 'blocked', reason: 'needs the key' }, '- R4 a\n- R7 b'), FULL, STICKY_EMPTY, ['call:c1:R4']);
    expect(linesOf(row)).toEqual(['● God speed ended · blocked', '  ⎿  needs the key', '2 decisions taken for you', '│ Export onlyR4', '│ scope · 5m ago', '│ you askedexport and import', '│ you gotthe import is not built', '│ to undobuild it too', '│ [ keep ]  [ undo ]  [ dismiss ]', closed('Of another run', 'scope'), '[ keep all 2 ]']);
    expect(buttonsOf(row, (b) => b.press).get('call:c1:keep-all')).toEqual({ do: 'keep', ids: [4, 7] });
  });

  it.each([
    ['off', { status: 'lifted', reason: 'you said stop' }, 'God speed is off. Ask the user at forks again.', ['● God speed ended · lifted on your word', '  ⎿  you said stop']],
    ['off', { status: 'not-an-order', reason: 'a question about it' }, 'God speed is off.', ['● God speed ended · no order given', '  ⎿  a question about it']],
    ['off', { status: 'resolved', reason: 'done' }, 'off\n- R4 a', ['● God speed ended · resolved', '  ⎿  done', '1 decision taken for you', closed('Export only', 'scope')]],
    ['answer', { id: 2, verdict: 'kept', outcome: 'left as is' }, 'Took S2 off; the sticky is empty. R4 kept.', ['● You kept · Export only', '  ⎿  left as is']],
    ['answer', { id: 2, verdict: 'flipped', outcome: 'built it' }, 'Took S2 off; the sticky is empty. R4 flipped by the user.', ['● You undid · Export only', '  ⎿  built it']],
    ['answer', { id: 2, verdict: 'kept', outcome: 'ok' }, 'Took S2 off; the sticky is empty.', ['● You kept', '  ⎿  ok']],
    ['answer', { id: 7, outcome: 'key found' }, 'Took S7 off; the sticky is empty.', ['● Settled', '  ⎿  key found']],
  ])('%s with %j', (name, input, output, lines) => {
    expect(linesOf(draw(call(name, input, output), logOf(R4)))).toEqual(lines);
  });

  it.each([
    ['ruling', 'Decision not logged'], ['off', 'God speed not ended'], ['answer', 'Answer not taken'],
  ])('a refused %s says so, with the reason', (name, words) => {
    expect(linesOf(draw(call(name, {}, 'name is missing.', { isErrored: true })))).toEqual([`● ${words}`, '  ⎿  name is missing.']);
  });

  const done = call('ruling', FIELDS, 'Logged R4; 1 ruling (1 live).');
  it.each([
    ['a call of ours', done, true, true],
    ['still running', { ...done, output: undefined, isRunning: true }, true, false],
    ['another plugin\'s', { ...done, tool: 'mcp__easel__chart' }, false, false],
    ['no tool of ours', call('nap', {}, 'x'), false, false],
    ['the expanded view', { ...done, isExpanded: true }, false, false],
    ['interrupted', { ...done, isInterrupted: true }, false, false],
    ['errored without words', { ...done, output: undefined, isErrored: true }, false, false],
  ])('%s: row drawn %s, its result block %s', (_what, p, hasRow, hidesResult) => {
    expect([draw(p) !== undefined, isResultDrawn(p)]).toEqual([hasRow, hidesResult]);
  });
});
