import { describe, expect, it } from 'vitest';
const HELD_LINE = "The standalone god-speed skill is installed too: this plugin answers /god-speed in its place and keeps it out of the model's skill list.\nTyped mid-turn, /god-speed waits for the turn to end; the band's lift works at once. Remove that skill's folder to make /god-speed immediate.";
import { commandRun, durationText, OFF, statusText, switchCompacted, switchOff, switchOn, switchRead, toastText, toolLift, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 1_000_000;
const ON: GodSpeed = { isOn: true, since: T, by: 'prompt', reason: null, requests: 2, told: 'on', hasLaw: true, restate: false };
const BASE = { since: T, by: 'command', reason: null, requests: 2 } as const;

describe('switch', () => {
  it('reads a stored switch, and anything else as off', () => {
    expect(switchRead(ON)).toEqual(ON);
    for (const bad of [undefined, null, 'on', { isOn: 'yes' }, { ...ON, by: 'agent' }, { ...ON, told: 'maybe' }, { ...ON, hasLaw: 'yes' }, { ...ON, restate: null }, { ...BASE, isOn: true, due: 'maybe' }, { ...BASE, isOn: true, due: null, told: 'on' }]) expect(switchRead(bad)).toEqual(OFF);
  });

  it.each([
    [true, T, null, 'on', false],
    [true, T, 'law', null, false],
    [true, T, 'law-again', 'on', true],
    [false, T, 'lift', 'on', false],
    [false, T, null, 'off', false],
    [false, null, null, null, false],
  ] as const)('reads the old shape: on %s, since %s, due %j as told %j, restate %s', (isOn, since, due, told, restate) => {
    expect(switchRead({ ...BASE, isOn, since, due })).toEqual({ ...BASE, isOn, since, told, hasLaw: null, restate });
  });

  it('turns on keeping what the model was told, and leaves an on switch as it is', () => {
    expect(switchOn(OFF, 'band', T)).toEqual({ isOn: true, since: T, by: 'band', reason: null, requests: 0, told: null, hasLaw: false, restate: false });
    expect(switchOn({ ...OFF, since: T - 1, by: 'band', told: 'off', hasLaw: true, restate: true }, 'command', T)).toEqual({ isOn: true, since: T, by: 'command', reason: null, requests: 0, told: 'off', hasLaw: true, restate: true });
    expect(switchOn(ON, 'command', T + 5)).toBe(ON);
  });

  it('turns off: a user lift keeps what the model was told, the model lift is the telling', () => {
    expect(switchOff(ON, 'command', T + 1)).toEqual({ isOn: false, since: T + 1, by: 'command', reason: null, requests: 2, told: 'on', hasLaw: true, restate: false });
    expect(switchOff({ ...ON, restate: true }, 'model', T + 1, 'asked')).toEqual({ isOn: false, since: T + 1, by: 'model', reason: 'asked', requests: 2, told: 'off', hasLaw: true, restate: false });
    expect(switchOff(OFF, 'band', T)).toBe(OFF);
  });

  it.each([
    ['on and told', ON, { ...ON, hasLaw: null, restate: true }],
    ['off and told off', { ...ON, isOn: false, told: 'off' }, { ...ON, isOn: false, told: 'off', hasLaw: null, restate: true }],
    ['never told', OFF, { ...OFF, hasLaw: null, restate: false }],
  ] as const)('a compaction %s: the law unknown, restated only once told', (_name, s, after) => {
    expect(switchCompacted(s as GodSpeed)).toEqual(after);
  });

  it('answers the model tool', () => {
    expect(toolLift(ON, { agentId: 'a1', reason: 'x', now: T })).toEqual({ deny: 'Only the main chat may lift god speed; report the reason to it instead.' });
    expect(toolLift(ON, { reason: '  ', now: T })).toEqual({ deny: 'god_speed_off needs a reason: what the user said, or why the phrase was no order.' });
    expect(toolLift(OFF, { reason: 'stop', now: T })).toEqual({ text: 'God speed is already off; nothing changed.', next: OFF });
    const long = 'r'.repeat(201);
    expect(toolLift(ON, { reason: long, now: T + 9 })).toEqual({ text: 'God speed is off. Ask the user at forks again.', next: { isOn: false, since: T + 9, by: 'model', reason: 'r'.repeat(200), requests: 2, told: 'off', hasLaw: true, restate: false } });
  });

  it.each([
    ['on', OFF, true, 'God speed on: the model decides every fork alone until you lift it.', true],
    ['', OFF, true, 'God speed on: the model decides every fork alone until you lift it.', true],
    ['ON ', OFF, false, 'Only the user turns god speed on, by typing /god-speed on.', false],
    ['', OFF, false, 'Only the user turns god speed on, by typing /god-speed on.', false],
    ['on', ON, true, 'God speed is already on.', true],
    ['off', ON, false, 'God speed off: the model asks you at forks again.', false],
    ['', ON, true, 'God speed off: the model asks you at forks again.', false],
    ['off', OFF, true, 'God speed is already off.', false],
    ['status', ON, false, 'God speed is on: for 12m, 2 requests.', true],
    ['maybe', OFF, true, 'Usage: /god-speed [on|off|status]; bare /god-speed toggles.', false],
  ] as const)('/god-speed %j from %o (user %s)', (args, s, isUser, text, isOn) => {
    const out = commandRun(s, args, isUser, T + 12 * 60_000);
    expect([out.text, out.next.isOn]).toEqual([text, isOn]);
  });

  it('formats durations, status and toasts', () => {
    expect([durationText(T, T + 59_000), durationText(T, T + 60_000), durationText(T, T + 65 * 60_000)]).toEqual(['<1m', '1m', '1h 05m']);
    expect(statusText(OFF, T)).toBe('God speed is off.');
    expect(commandRun(OFF, 'status', true, T, true).text).toBe(`God speed is off.\n${HELD_LINE}`);
    expect(commandRun(ON, 'status', true, T + 12 * 60_000, true).text).toBe(`God speed is on: for 12m, 2 requests.\n${HELD_LINE}`);
    expect(commandRun(OFF, 'status', true, T, false).text).toBe('God speed is off.');
    expect(commandRun(OFF, 'on', false, T, true)).toEqual({ text: 'Only the user turns god speed on, by typing /god-speed on.', next: OFF });
    expect(toastText(switchOn(OFF, 'command', T))).toBe('⚡ God speed on, turned on by you');
    expect(toastText(switchOff(ON, 'model', T, 'user said stop'))).toBe('○ God speed off, lifted by the model: user said stop');
  });
});
