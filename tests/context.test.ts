import { describe, expect, it } from 'vitest';
import { askRefusal, lawBody, lawNeedle, lineOwed, messagesHoldText, promptContext, skillNamesGodSpeed, skillRefusal } from '../plugins/god-speed/src/context';
import { DEFAULT_PHRASE, phrasesCompile } from '../plugins/god-speed/src/phrase';
import { RULINGS_EMPTY, rulingsParse, type RulingsLog } from '../plugins/god-speed/src/rulings';
import { STICKY_EMPTY, stickyLines, type GodSpeedSticky } from '../plugins/god-speed/src/sticky';
import { OFF, switchCompacted, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const patterns = phrasesCompile([DEFAULT_PHRASE]).patterns;
const LAW = 'THE LAW';
const ON_PROMPT = 'God speed is on: the user turned it on with this prompt. Its law follows and binds until god speed ends; do not load the god-speed skill.';

const PINNED_LINE_TEXT = 'Still on the sticky, waiting on the user; take each off with god_speed_answer once the user answers it:\n- S1 · question: Keep the old route? (meanwhile: kept behind a flag)';
const RULED_LINE_TEXT = 'Rulings you took for the user that still stand; each holds until the user reverses it:\n- R1 Window fallback: Kept the 100k window behind compact.window.';

describe('context', () => {
  it('strips the frontmatter from the law', () => {
    expect(lawBody('---\nname: god-speed\n---\n\n# Body\n')).toBe('# Body');
    expect(lawBody('# No frontmatter')).toBe('# No frontmatter');
  });

  const say = (s: GodSpeed, text: string, now: number, lawFound = false) => promptContext(s, { text, isUser: true, now }, patterns, LAW, lawFound);

  it('turns on at the user typed phrase and carries the law once, then nothing', () => {
    const first = say(OFF, 'ship it, god speed', 5);
    expect(first).toEqual({ next: { isOn: true, since: 5, by: 'prompt', reason: null, status: null, isUnread: false, requests: 1, told: 'on', hasLaw: true, restate: false }, context: [ON_PROMPT, LAW] });
    const second = say(first.next, 'next one', 6);
    expect(second).toEqual({ next: { ...first.next, requests: 2 }, context: [] });
  });

  it('a prompt not typed by the user never turns it on, and counts no request while on', () => {
    expect(promptContext(OFF, { text: 'god speed', isUser: false, now: 5 }, patterns, LAW, false)).toEqual({ next: OFF, context: [] });
    const on = say(OFF, 'god speed', 1).next;
    expect(promptContext(on, { text: 'task done', isUser: false, now: 5 }, patterns, LAW, false)).toEqual({ next: on, context: [] });
  });

  it.each([
    ['command', 'with /god-speed on'],
    ['band', 'from the band above the prompt'],
  ] as const)('carries the law after a first on by %s', (by, how) => {
    expect(say(switchOn(OFF, by, 1), 'go', 2).context).toEqual([`God speed is on: the user turned it on ${how}. Its law follows and binds until god speed ends; do not load the god-speed skill.`, LAW]);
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
    expect(say(switchOn(quiet.next, 'band', 5), 'go', 6).context).toEqual(['God speed is on again: the user turned it on from the band above the prompt. Its law, given earlier in this chat, binds until god speed ends.']);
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
    expect(promptContext(off, { text: 'a task finished', isUser: false, now: 3 }, patterns, LAW, false)).toEqual({ next: off, context: [] });
    expect(say(off, 'hi', 3)).toEqual({ next: { ...off, isUnread: false }, context: [] });
  });

  it.each([
    ['law gone', false, [`God speed is on: the user turned it on earlier in this chat. Its law follows and binds until god speed ends; do not load the god-speed skill.`, LAW]],
    ['law still there', true, ['God speed is still on: its law, given earlier in this chat, still binds.']],
  ] as const)('a compaction while on, %s, restates once', (_name, lawFound, lines) => {
    const compacted = switchCompacted(say(OFF, 'god speed', 1).next);
    const first = say(compacted, 'go', 2, lawFound);
    expect(first.context).toEqual(lines);
    expect(say(first.next, 'go', 3).context).toEqual([]);
  });

  const PINNED: GodSpeedSticky = { next: 2, items: [{ id: 1, kind: 'question', text: 'Keep the old route?', ruling: 'kept behind a flag', at: 1 }] };
  const RULED = rulingsParse([
    '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","name":"Window fallback","text":"Kept the 100k window behind compact.window."}',
    '{"at":"2026-12-12T10:05:00Z","id":2,"kind":"ruling","name":"Legacy route","text":"Dropped the legacy route.","sticky":1}',
    '{"at":"2026-12-12T10:09:00Z","kind":"answer","ruling":2,"verdict":"kept","outcome":"user agreed"}',
  ].join('\n'));
  const RULED_PINNED = rulingsParse([
    '{"at":"2026-12-12T10:04:00Z","id":1,"kind":"ruling","name":"Window fallback","text":"Kept the 100k window behind compact.window."}',
    '{"at":"2026-12-12T10:05:00Z","id":2,"kind":"ruling","name":"Flag route","text":"kept behind a flag","sticky":1}',
  ].join('\n'));
  const RULED_LINE = 'Rulings you took for the user that still stand; each holds until the user reverses it:\n- R1 Window fallback: Kept the 100k window behind compact.window.';
  const PINNED_LINE = 'Still on the sticky, waiting on the user; take each off with god_speed_answer once the user answers it:\n- S1 · question: Keep the old route? (meanwhile: kept behind a flag)';
  it.each([
    ['on, law gone', switchCompacted(say(OFF, 'god speed', 1).next), false, PINNED, [`God speed is on: the user turned it on earlier in this chat. Its law follows and binds until god speed ends; do not load the god-speed skill.`, LAW, PINNED_LINE]],
    ['on, law still there', switchCompacted(say(OFF, 'god speed', 1).next), true, PINNED, ['God speed is still on: its law, given earlier in this chat, still binds.', PINNED_LINE]],
    ['off after a model lift', switchCompacted(switchOff(say(OFF, 'god speed', 1).next, 'model', 2, 'asked')), false, PINNED, ['God speed is off. Ask the user at forks.', PINNED_LINE]],
    ['on, an empty sticky', switchCompacted(say(OFF, 'god speed', 1).next), true, STICKY_EMPTY, ['God speed is still on: its law, given earlier in this chat, still binds.']],
    ['no compaction', say(OFF, 'god speed', 1).next, true, PINNED, []],
    ['on, live and settled rulings', switchCompacted(say(OFF, 'god speed', 1).next), true, STICKY_EMPTY, ['God speed is still on: its law, given earlier in this chat, still binds.', RULED_LINE], RULED],
    ['on, the sticky and rulings', switchCompacted(say(OFF, 'god speed', 1).next), true, PINNED, ['God speed is still on: its law, given earlier in this chat, still binds.', PINNED_LINE, RULED_LINE], RULED],
    ['no compaction, rulings', say(OFF, 'god speed', 1).next, true, PINNED, [], RULED],
    ['on, a live ruling pinned with S1 listed only with it', switchCompacted(say(OFF, 'god speed', 1).next), true, PINNED, ['God speed is still on: its law, given earlier in this chat, still binds.', PINNED_LINE, RULED_LINE], RULED_PINNED],
  ] as const)('the restate after a compaction lists the sticky and the live rulings: %s', (_name, s, lawFound, sticky, lines, rulings: RulingsLog = RULINGS_EMPTY) => {
    expect(stickyLines(PINNED)).toEqual([PINNED_LINE]);
    expect(promptContext(s, { text: 'go', isUser: true, now: 3 }, patterns, LAW, lawFound, sticky, rulings).context).toEqual(lines);
  });

  it('a compaction while off after god speed ran restates the off line once', () => {
    const off = switchOff(say(OFF, 'god speed', 1).next, 'model', 2, 'asked');
    const first = say(switchCompacted(off), 'hi', 3);
    expect(first.context).toEqual(['God speed is off. Ask the user at forks.']);
    expect(say(first.next, 'hi', 4).context).toEqual([]);
  });

  it('a chat that never used god speed gets after a compaction only what it logged with god speed off, once', () => {
    const compacted = switchCompacted(OFF);
    expect(say(compacted, 'hi', 1)).toEqual({ next: { ...compacted, restate: false }, context: [] });
    const first = promptContext(compacted, { text: 'go', isUser: true, now: 3 }, patterns, LAW, false, PINNED, RULED);
    expect(first.context).toEqual([PINNED_LINE_TEXT, RULED_LINE_TEXT]);
    expect(promptContext(first.next, { text: 'go', isUser: true, now: 4 }, patterns, LAW, false, PINNED, RULED).context).toEqual([]);
    expect(lineOwed(compacted)).toBe(true);
  });

  it('the hasLaw known wins over a look the adapter made', () => {
    const on = say(OFF, 'god speed', 1).next;
    const off = say(switchOff(on, 'band', 2), 'hi', 3).next;
    expect(say(switchOn(off, 'band', 4), 'go', 5, false).context).toEqual(['God speed is on again: the user turned it on from the band above the prompt. Its law, given earlier in this chat, binds until god speed ends.']);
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
    ['on, the main chat', switchOn(OFF, 'prompt', 1), undefined, "God speed is on: decide this yourself. A ruling, one of god_speed_ruling's kinds, is logged there, the question in its question field when the user reserved the call or the ruling is rework or never; craft is decided silently."],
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
