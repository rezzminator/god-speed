import { describe, expect, it } from 'vitest';
import { lawBody, promptContext, skillNamesGodSpeed, skillRefusal, dueLines, STILL_ON } from '../plugins/god-speed/src/context';
import { DEFAULT_PHRASE, phrasesCompile } from '../plugins/god-speed/src/phrase';
import { OFF, switchCompacted, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const patterns = phrasesCompile([DEFAULT_PHRASE]).patterns;
const LAW = 'THE LAW';
const ON_PROMPT = 'God speed is on: the user turned it on with this prompt. Its law follows and binds every request until god speed is lifted; do not load the god-speed skill.';

describe('context', () => {
  it('strips the frontmatter from the law', () => {
    expect(lawBody('---\nname: god-speed\n---\n\n# Body\n')).toBe('# Body');
    expect(lawBody('# No frontmatter')).toBe('# No frontmatter');
  });

  it('turns on at the user typed phrase and carries the law once, then the still-on line', () => {
    const first = promptContext(OFF, { text: 'ship it, god speed', isUser: true, now: 5 }, patterns, LAW);
    expect(first).toEqual({ next: { isOn: true, since: 5, by: 'prompt', reason: null, requests: 1, due: null }, context: [ON_PROMPT, LAW] });
    const second = promptContext(first.next, { text: 'next one', isUser: true, now: 6 }, patterns, LAW);
    expect(second).toEqual({ next: { ...first.next, requests: 2 }, context: [STILL_ON] });
  });

  it('a prompt not typed by the user never turns it on', () => {
    expect(promptContext(OFF, { text: 'god speed', isUser: false, now: 5 }, patterns, LAW)).toEqual({ next: OFF, context: [] });
  });

  it('a non-user prompt while on carries the still-on line and counts no request', () => {
    const on = { ...switchOn(OFF, 'command', 1), due: null };
    expect(promptContext(on, { text: 'task done', isUser: false, now: 5 }, patterns, LAW)).toEqual({ next: on, context: [STILL_ON] });
  });

  it.each([
    ['command', false, 'with /god-speed on'],
    ['band', false, 'from the band above the prompt'],
    ['command', true, 'earlier in this chat'],
  ] as const)('carries the law due after an on by %s (after compaction: %s)', (by, compacted, how) => {
    let s: GodSpeed = switchOn(OFF, by, 1);
    if (compacted) s = switchCompacted({ ...s, due: null });
    expect(promptContext(s, { text: 'go', isUser: true, now: 2 }, patterns, LAW).context).toEqual([`God speed is on: the user turned it on ${how}. Its law follows and binds every request until god speed is lifted; do not load the god-speed skill.`, LAW]);
  });

  it.each([
    ['command', 'God speed is off: the user lifted it with /god-speed off. Ask the user at forks again.'],
    ['band', 'God speed is off: the user lifted it from the band above the prompt. Ask the user at forks again.'],
  ] as const)('carries the lift line once after a lift by %s', (by, line) => {
    const off = switchOff({ ...switchOn(OFF, 'prompt', 1), due: null }, by, 2);
    const first = promptContext(off, { text: 'hi', isUser: true, now: 3 }, patterns, LAW);
    expect(first.context).toEqual([line]);
    expect(promptContext(first.next, { text: 'hi', isUser: true, now: 4 }, patterns, LAW).context).toEqual([]);
  });

  it('a model lift leaves no line for the next prompt', () => {
    const off = switchOff({ ...switchOn(OFF, 'prompt', 1), due: null }, 'model', 2, 'asked');
    expect(promptContext(off, { text: 'hi', isUser: true, now: 3 }, patterns, LAW).context).toEqual([]);
  });

  it('the running turn gets only a due law or lift, never the still-on line', () => {
    const on = switchOn(OFF, 'band', 1);
    expect(dueLines(on, LAW).lines).toEqual(['God speed is on: the user turned it on from the band above the prompt. Its law follows and binds every request until god speed is lifted; do not load the god-speed skill.', LAW]);
    expect(dueLines({ ...on, due: null }, LAW).lines).toEqual([]);
  });

  it.each([
    ['god-speed', true], ['/god-speed', true], ['God-Speed', true], ['acme:god-speed', true], ['x:god-speed', true],
    ['god-speed-lite', false], ['godspeed', false], ['a:b:god-speed', false], [42, false],
  ])('Skill %j names the law: %s', (skill, expected) => {
    expect(skillNamesGodSpeed(skill)).toBe(expected);
  });

  it('refuses a Skill load in both states', () => {
    expect(skillRefusal(OFF)).toBe('Only the user turns god speed on: by typing the phrase, /god-speed on or the band above the prompt.');
    expect(skillRefusal(switchOn(OFF, 'prompt', 1))).toBe('God speed is already on in this chat and its law is already in your context; nothing to load.');
  });
});
