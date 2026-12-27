import { describe, expect, it } from 'vitest';
import { bandLayout, cells, needsLayout, type NeedPiece } from '../plugins/god-speed/src/band';
import { lineOwed, owedLines, promptContext } from '../plugins/god-speed/src/context';
import { linesLogged, needsCall, needsUnread } from '../plugins/god-speed/src/needs';
import { DEFAULT_PHRASE, phrasesCompile } from '../plugins/god-speed/src/phrase';
import { OFF, switchCompacted, switchOff, switchOn, switchRead, toolLift, type GodSpeed } from '../plugins/god-speed/src/switch';

const LOGIN = { need: 'Log in with gh auth login', meanwhile: 'writing the docs' };
const PICK = { need: 'May I delete the old export folder?' };
const OPEN: GodSpeed = { ...OFF, needs: [LOGIN, PICK] };
const call = (s: GodSpeed, needs: unknown, agentId?: string) => needsCall(s, { needs, ...(agentId === undefined ? {} : { agentId }) });
const SHOWN = (n: number, noun = 'needs') => `Shown above the user's prompt: ${n} ${noun}. The work goes on: do not wait for an answer.`;
const patterns = phrasesCompile([DEFAULT_PHRASE]).patterns;
const BOARD = { path: '/s/board.x.md', hasBoard: false };
const TOLD = 'Still shown to the user as needed from them: (1) Log in with gh auth login (2) May I delete the old export folder? Where this answers one, apply it and send god_speed_need the list that is left ([] when none).';

describe('needs: the list', () => {
  it('takes the whole list, replaces it, and names only the new needs', () => {
    expect(call(OFF, [LOGIN])).toEqual({ text: SHOWN(1, 'need'), next: { ...OFF, needs: [LOGIN] }, fresh: [LOGIN] });
    expect(call({ ...OFF, needs: [LOGIN] }, [LOGIN, PICK])).toEqual({ text: SHOWN(2), next: OPEN, fresh: [PICK] });
    expect(call(OPEN, [PICK])).toEqual({ text: SHOWN(1, 'need'), next: { ...OFF, needs: [PICK] }, fresh: [] });
  });

  it('an empty list clears it, and the same list again changes nothing', () => {
    expect(call(OPEN, [])).toEqual({ text: 'Cleared: nothing is shown as needed from the user. The work goes on.', next: OFF, fresh: [] });
    const same = call(OPEN, [LOGIN, PICK]);
    expect('next' in same && same.next === OPEN).toBe(true);
  });

  it('keeps one line per field, drops a blank meanwhile and a repeated need', () => {
    expect(call(OFF, [{ need: 'pay\u202eeulav\u2069now' }])).toMatchObject({ next: { needs: [{ need: 'pay eulav now' }] } });
    expect(call(OFF, [{ need: '  Approve\nthe \u001b[31m spend ', meanwhile: '   ' }, { need: 'Approve the [31m spend' }])).toMatchObject({ next: { needs: [{ need: 'Approve the [31m spend' }] } });
  });

  it.each([
    ['five needs', Array.from({ length: 5 }, (_, i) => ({ need: `n${i}` })), undefined],
    ['six needs', Array.from({ length: 6 }, (_, i) => ({ need: `n${i}` })), 'god_speed_need holds at most 5 needs; 6 were sent. The list is unchanged.'],
    ['a need of 200', [{ need: 'x'.repeat(200) }], undefined],
    ['a need of 201', [{ need: 'x'.repeat(201) }], 'god_speed_need: need 1 is 201 characters; the most is 200. The list is unchanged.'],
    ['a meanwhile of 120', [{ need: 'x', meanwhile: 'y'.repeat(120) }], undefined],
    ['a meanwhile of 121', [{ need: 'x', meanwhile: 'y'.repeat(121) }], "god_speed_need: need 1's meanwhile is 121 characters; the most is 120. The list is unchanged."],
    ['no list', undefined, 'god_speed_need needs `needs`: the whole list, [] to clear it. The list is unchanged.'],
    ['a string', 'log in', 'god_speed_need needs `needs`: the whole list, [] to clear it. The list is unchanged.'],
    ['a bare string entry', ['log in'], 'god_speed_need: need 1 has no `need` text. The list is unchanged.'],
    ['a null entry', [null], 'god_speed_need: need 1 has no `need` text. The list is unchanged.'],
    ['a blank need', [LOGIN, { need: ' \n ' }], 'god_speed_need: need 2 has no `need` text. The list is unchanged.'],
    ['a number meanwhile', [{ need: 'x', meanwhile: 3 }], "god_speed_need: need 1's meanwhile is not text. The list is unchanged."],
  ])('%s', (_name, needs, deny) => {
    const out = call(OFF, needs);
    expect('deny' in out ? out.deny : undefined).toBe(deny);
  });

  it('refuses a sub-agent', () => {
    expect(call(OFF, [LOGIN], 'a1')).toEqual({ deny: 'Only the main chat lists what the user is needed for; return it to your parent instead.' });
  });
});

describe('needs: kept', () => {
  it('stays through god speed ending, turning on again and a compaction, and reads back as stored', () => {
    const on = switchOn(OPEN, 'band', 1);
    for (const s of [switchOff(on, 'model', 2, 'done', 'resolved'), switchOff(on, 'band', 2), switchCompacted(on), on]) {
      expect(switchRead(JSON.parse(JSON.stringify(s))).needs).toEqual([LOGIN, PICK]);
    }
    expect(switchRead(JSON.parse(JSON.stringify(switchCompacted(OPEN)))).needsRestate).toBe(true);
    expect(switchCompacted(OFF).needsRestate).toBe(false);
  });

  it.each([[undefined], ['log in'], [[{}]]])('a stored list that is %j reads empty and keeps the switch', (needs) => {
    const { needs: _drop, needsRestate: _flag, ...stored } = switchOn(OFF, 'band', 1);
    expect(switchRead({ ...stored, ...(needs === undefined ? {} : { needs }) })).toMatchObject({ isOn: true, needs: [], needsRestate: false });
  });

  it('a broken entry or switch loses no other need, and what is left out is counted', () => {
    const stored = { ...switchOn(OPEN, 'band', 1), needs: [LOGIN, {}, PICK] };
    expect(switchRead(stored).needs).toEqual([LOGIN, PICK]);
    expect(switchRead({ ...stored, isOn: 'yes' })).toEqual(OPEN);
    expect(switchRead({ ...stored, told: 'maybe' })).toEqual(OPEN);
    expect([needsUnread(stored), needsUnread({ needs: 'log in' }), needsUnread({ needs: Array.from({ length: 6 }, (_, i) => ({ need: `n${i}` })) }), needsUnread(OPEN), needsUnread(null)]).toEqual([1, 1, 1, 0, 0]);
  });

  it("god speed's end names the open needs, and only when there are any", () => {
    const on = switchOn(OPEN, 'band', 1);
    const tail = " Only the user can give these, still shown above their prompt; put them first among your report's open questions: (1) Log in with gh auth login (2) May I delete the old export folder?";
    for (const status of ['resolved', 'blocked', 'lifted', 'not-an-order']) {
      const out = toolLift(on, { status, reason: 'r', now: 2 }, BOARD);
      expect('text' in out ? out.text.endsWith(tail) : out).toBe(true);
    }
    const none = toolLift(switchOn(OFF, 'band', 1), { status: 'lifted', reason: 'r', now: 2 }, BOARD);
    expect('text' in none ? none.text : none).toBe('God speed is off. Ask the user at forks again.');
    const again = toolLift(OPEN, { status: 'lifted', reason: 'r', now: 2 }, BOARD);
    expect('text' in again ? again.text : again).toBe(`God speed is already off; nothing changed.${tail}`);
  });
});

describe('needs: told to the model', () => {
  const say = (s: GodSpeed, isUser: boolean, isTyped?: boolean) => promptContext(s, { text: 'here you go', isUser, now: 5, ...(isTyped === undefined ? {} : { isTyped }) }, patterns, 'LAW', false, BOARD);

  it("every prompt of the user's carries the open needs, a queued one too; nobody else's does", () => {
    expect(say(OPEN, true).context).toEqual([TOLD]);
    expect(say(OPEN, false, true).context).toEqual([TOLD]);
    expect(say(OPEN, false).context).toEqual([]);
    expect(say(OFF, true).context).toEqual([]);
  });

  it('after a compaction the list is owed once, on whatever comes first', () => {
    const summed = switchCompacted(OPEN);
    expect(lineOwed(summed, BOARD.path)).toBe(true);
    const owed = owedLines(summed, 'LAW', false, BOARD);
    expect(owed.lines).toEqual([TOLD]);
    expect(lineOwed(owed.next, BOARD.path)).toBe(false);
    // A prompt after the compaction says it once, not twice.
    expect(say(summed, true).context).toEqual([TOLD]);
    expect(say(summed, false).context).toEqual([TOLD]);
    // A queued one may be pulled back: the list stays owed. The log keeps none of its texts.
    expect(say(summed, false, true).next.needsRestate).toBe(true);
    expect(say(summed, true).next.needsRestate).toBe(false);
    expect(linesLogged([TOLD, 'a\nb'])).toEqual(['Still shown to the user as needed from them:', 'a']);
  });
});

/** The block as the rows a person reads, the meanwhile text bracketed, each row's padding dropped. */
const read = (rows: NeedPiece[][] | null) => rows?.map((row) => row.map((p) => (p.tone === 'meanwhile' ? `{${p.text}}` : p.text)).join('').trimEnd()) ?? null;

describe('needs: the block', () => {
  it.each([
    [120, [' NEEDS YOU (2)', ' • Log in with gh auth login {—\u00a0meanwhile: writing the docs}', ' • May I delete the old export folder?']],
    [30, [' NEEDS YOU (2)', ' • Log in with gh auth login', '   {—\u00a0meanwhile: writing the}', '   {docs}', ' • May I delete the old export', '   folder?']],
    [10, [' NEEDS YOU', ' (2)', ' • Log in', '   with gh', '   auth', '   login', '   {—\u00a0meanw}', '   {hile:}', '   {writing}', '   {the}', '   {docs}', ' • May I', '   delete', '   the old', '   export', '   folder?']],
  ])('at %i columns every word is there, wrapped, and every row fills the width', (columns, lines) => {
    const rows = needsLayout([LOGIN, PICK], columns)!;
    expect(read(rows)).toEqual(lines);
    expect(rows.filter((row) => cells(row.map((p) => p.text).join('')) !== columns).length).toBe(0);
  });

  it.each([1, 2, 3, 0])('at %i columns every letter is there, the bullet left out', (columns) => {
    const rows = needsLayout([{ need: 'ab 漢' }], columns)!;
    expect(rows.map((row) => row.map((p) => p.text).join('').trim()).join('').replace(/\s/g, '')).toBe('NEEDSYOU(1)ab漢');
  });

  it('a wide character takes two cells, and no need means no block', () => {
    expect([cells('⚡'), cells('漢字'), cells('ab')]).toEqual([2, 4, 2]);
    expect(needsLayout([], 80)).toBeNull();
  });

  it('is not the band: it draws where the band draws nothing', () => {
    expect(bandLayout(OPEN, { columns: 80, now: 0, frame: 0, isWorking: false, motion: true, mode: 'never' })).toBeNull();
    expect(needsLayout(OPEN.needs, 80)).not.toBeNull();
  });
});
