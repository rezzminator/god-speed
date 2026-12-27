import { describe, expect, it } from 'vitest';
import { askRefusal, lawBody, lawNeedle, lineOwed, messagesHoldText, promptContext, skillNamesGodSpeed, skillRefusal } from '../plugins/god-speed/src/context';
import { DEFAULT_PHRASE, phrasesCompile } from '../plugins/god-speed/src/phrase';
import { OFF, switchCompacted, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const patterns = phrasesCompile([DEFAULT_PHRASE]).patterns;
const LAW = 'THE LAW';
const ON_PROMPT = 'God speed is on: the user turned it on with this prompt. Its law follows and binds until god speed ends; do not load the god-speed skill.';

const BOARD = '/s/board.x.md';
const BOARD_LINE = 'The board is /s/board.x.md, not there yet: write it before your first edit and rewrite the whole file at each real change of state; the user watches it beside the chat; your file tools on it ask no permission, a shell command on it stops on one while the user is away.';
const BOARD_AGAIN = 'The board is /s/board.x.md, as last written: read it, then keep it true, rewriting the whole file at each real change of state; your file tools on it ask no permission, a shell command on it stops on one while the user is away.';

describe('context', () => {
  it('strips the frontmatter from the law', () => {
    expect(lawBody('---\nname: god-speed\n---\n\n# Body\n')).toBe('# Body');
    expect(lawBody('# No frontmatter')).toBe('# No frontmatter');
  });

  const say = (s: GodSpeed, text: string, now: number, lawFound = false, hasBoard = false) => promptContext(s, { text, isUser: true, now }, patterns, LAW, lawFound, { path: BOARD, hasBoard });

  it('turns on at the user typed phrase and carries the law once, then nothing', () => {
    const first = say(OFF, 'ship it, god speed', 5);
    expect(first).toEqual({ next: { isOn: true, since: 5, by: 'prompt', reason: null, status: null, isUnread: false, requests: 1, told: 'on', hasLaw: true, restate: false, board: BOARD, paneClosedAt: null, needs: [], needsRestate: false }, context: [ON_PROMPT, LAW, BOARD_LINE] });
    const second = say(first.next, 'next one', 6);
    expect(second).toEqual({ next: { ...first.next, requests: 2 }, context: [] });
  });

  it('a prompt not typed by the user never turns it on, and counts no request while on', () => {
    expect(promptContext(OFF, { text: 'god speed', isUser: false, now: 5 }, patterns, LAW, false, { path: BOARD, hasBoard: false })).toEqual({ next: OFF, context: [] });
    const on = say(OFF, 'god speed', 1).next;
    expect(promptContext(on, { text: 'task done', isUser: false, now: 5 }, patterns, LAW, false, { path: BOARD, hasBoard: false })).toEqual({ next: on, context: [] });
  });

  it.each([
    ['command', 'with /god-speed on'],
    ['band', 'from the band above the prompt'],
  ] as const)('carries the law after a first on by %s', (by, how) => {
    expect(say(switchOn(OFF, by, 1), 'go', 2).context).toEqual([`God speed is on: the user turned it on ${how}. Its law follows and binds until god speed ends; do not load the god-speed skill.`, LAW, BOARD_LINE]);
  });

  it.each([
    ['command', 'God speed is off: the user lifted it with /god-speed off. Ask the user at forks again.'],
    ['band', 'God speed is off: the user lifted it from the band above the prompt. Ask the user at forks again.'],
  ] as const)('carries the lift line once after a lift by %s, then one short line when on again', (by, line) => {
    const off = switchOff(say(OFF, 'god speed', 1).next, by, 2);
    const first = say(off, 'hi', 3);
    expect(first.context).toEqual([line]);
    const quiet = say(first.next, 'hi', 4);
    expect(quiet.context).toEqual([]);
    expect(say(switchOn(quiet.next, 'band', 5), 'go', 6).context).toEqual(['God speed is on again: the user turned it on from the band above the prompt. Its law, given earlier in this chat, binds until god speed ends.', BOARD_LINE]);
  });

  it('on, off and on again with no delivery between sends nothing; off, on and off too', () => {
    const on = say(OFF, 'god speed', 1).next;
    expect(say(switchOn(switchOff(on, 'band', 2), 'command', 3), 'go', 4).context).toEqual([]);
    const off = say(switchOff(on, 'band', 2), 'hi', 3).next;
    expect(say(switchOff(switchOn(off, 'band', 4), 'command', 5), 'hi', 6).context).toEqual([]);
  });

  it("a model end leaves no line for the next prompt, and only the user's prompt reads its outcome", () => {
    const off = switchOff(say(OFF, 'god speed', 1).next, 'model', 2, 'done', 'resolved');
    expect(off.isUnread).toBe(true);
    expect(promptContext(off, { text: 'a task finished', isUser: false, now: 3 }, patterns, LAW, false, { path: BOARD, hasBoard: false })).toEqual({ next: off, context: [] });
    expect(say(off, 'hi', 3)).toEqual({ next: { ...off, isUnread: false }, context: [] });
  });

  it.each([
    ['law gone', false, [`God speed is on: the user turned it on earlier in this chat. Its law follows and binds until god speed ends; do not load the god-speed skill.`, LAW, BOARD_AGAIN]],
    ['law still there', true, ['God speed is still on: its law, given earlier in this chat, still binds.', BOARD_AGAIN]],
  ] as const)('a compaction while on, %s, restates once', (_name, lawFound, lines) => {
    const compacted = switchCompacted(say(OFF, 'god speed', 1).next);
    const first = say(compacted, 'go', 2, lawFound, true);
    expect(first.context).toEqual(lines);
    expect(say(first.next, 'go', 3).context).toEqual([]);
  });

  it('a board at another path is told once, alone, while on only', () => {
    const on = say(OFF, 'god speed', 1).next;
    const moved = { ...on, board: '/s/board.old.md' };
    expect([lineOwed(on, BOARD), lineOwed(moved, BOARD), lineOwed({ ...moved, isOn: false, told: 'off' }, BOARD)]).toEqual([false, true, false]);
    const first = say(moved, 'go', 2);
    expect(first.context).toEqual([BOARD_LINE]);
    expect(say(first.next, 'go', 3).context).toEqual([]);
  });

  it('a compaction while off after god speed ran restates the off line once', () => {
    const off = switchOff(say(OFF, 'god speed', 1).next, 'model', 2, 'asked');
    const first = say(switchCompacted(off), 'hi', 3);
    expect(first.context).toEqual(['God speed is off. Ask the user at forks.']);
    expect(say(first.next, 'hi', 4).context).toEqual([]);
  });

  it('a chat that never used god speed is owed nothing after a compaction', () => {
    const compacted = switchCompacted(OFF);
    expect(say(compacted, 'hi', 1)).toEqual({ next: { ...compacted, restate: false }, context: [] });
  });

  it('the hasLaw known wins over a look the adapter made', () => {
    const on = say(OFF, 'god speed', 1).next;
    const off = say(switchOff(on, 'band', 2), 'hi', 3).next;
    expect(say(switchOn(off, 'band', 4), 'go', 5, false).context).toEqual(['God speed is on again: the user turned it on from the band above the prompt. Its law, given earlier in this chat, binds until god speed ends.', BOARD_LINE]);
  });

  it.each([
    ['the first line over 80 characters', `# T\n\n${'a'.repeat(80)}\n${'b'.repeat(81)}\n${'c'.repeat(90)}`, 'b'.repeat(81)],
    ['none over 80', `# T\n${'a'.repeat(80)}`, ''],
  ])('the law needle is %s', (_name, law, needle) => {
    expect(lawNeedle(law)).toBe(needle);
  });

  const NEEDLE = 'n'.repeat(81);
  it.each([
    ['a text block', [{ role: 'user', content: [{ type: 'text', text: `<r>${NEEDLE}</r>` }] }], true],
    ['a tool result string', [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: `x${NEEDLE}` }] }], true],
    ['a tool result text block', [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: [{ type: 'text', text: NEEDLE }] }] }], true],
    ['a tool use input only', [{ role: 'assistant', content: [{ type: 'tool_use', id: 't', name: 'Write', input: { content: NEEDLE } }] }], false],
    ['the summary without it', [{ role: 'user', content: [{ type: 'text', text: 'summary' }] }], false],
    ['no messages', [], false],
    ['malformed messages', [null, 'x', { content: 'y' }, { content: [null, 7] }], false],
  ])('the needle in %s is found: %s', (_name, messages, found) => {
    expect(messagesHoldText(messages, NEEDLE)).toBe(found);
  });

  it('an empty needle is never found', () => {
    expect(messagesHoldText([{ role: 'user', content: [{ type: 'text', text: 'anything' }] }], '')).toBe(false);
  });

  it.each([
    ['god-speed', true], ['/god-speed', true], ['God-Speed', true], ['acme:god-speed', true], ['x:god-speed', true],
    ['god-speed-lite', false], ['godspeed', false], ['a:b:god-speed', false], [42, false],
  ])('Skill %j names the law: %s', (skill, expected) => {
    expect(skillNamesGodSpeed(skill)).toBe(expected);
  });

  it.each([
    ['on, the main chat', switchOn(OFF, 'prompt', 1), undefined, 'God speed is on: decide this yourself and go on. A call the user reserved goes on the board, under what waits for their answer, with what you went on with, and what only they can give goes into god_speed_need at once; any other decision that changes what they get goes there with how to reverse it.'],
    ['on, a sub-agent', switchOn(OFF, 'prompt', 1), 'a1', null],
    ['off, the main chat', OFF, undefined, null],
  ] as const)('an AskUserQuestion call %s is refused: %j', (_name, s, agentId, deny) => {
    expect(askRefusal(s, agentId)).toBe(deny);
  });

  it('refuses a Skill load in both states', () => {
    expect(skillRefusal(OFF)).toBe('Only the user turns god speed on: by typing the phrase, /god-speed on or the band above the prompt.');
    expect(skillRefusal(switchOn(OFF, 'prompt', 1))).toBe('God speed is already on in this chat and its law is already in your context; nothing to load.');
  });
});
