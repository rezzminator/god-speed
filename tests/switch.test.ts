import { describe, expect, it } from 'vitest';
const HELD_LINE = "The standalone god-speed skill is installed too: this plugin answers /god-speed in its place and keeps it out of the model's skill list.\nTyped mid-turn, /god-speed waits for the turn to end; the band's lift works at once. Remove that skill's folder to make /god-speed immediate.";
import { commandRun, durationText, OFF, statusText, switchCompacted, switchOff, switchOn, switchRead, toastText, toolLift, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 1_000_000;
const ON: GodSpeed = { isOn: true, since: T, by: 'prompt', reason: null, requests: 2, due: null };

describe('switch', () => {
  it('reads a stored switch, and anything else as off', () => {
    expect(switchRead(ON)).toEqual(ON);
    for (const bad of [undefined, null, 'on', { isOn: 'yes' }, { ...ON, by: 'agent' }, { ...ON, due: 'maybe' }]) expect(switchRead(bad)).toEqual(OFF);
  });

  it('turns on with the law due, and leaves an on switch as it is', () => {
    expect(switchOn(OFF, 'band', T)).toEqual({ isOn: true, since: T, by: 'band', reason: null, requests: 0, due: 'law' });
    expect(switchOn(ON, 'command', T + 5)).toBe(ON);
  });

  it('turns off: a user lift leaves the lift line due, the model lift none', () => {
    expect(switchOff(ON, 'command', T + 1)).toEqual({ isOn: false, since: T + 1, by: 'command', reason: null, requests: 2, due: 'lift' });
    expect(switchOff(ON, 'model', T + 1, 'asked')).toEqual({ isOn: false, since: T + 1, by: 'model', reason: 'asked', requests: 2, due: null });
    expect(switchOff(OFF, 'band', T)).toBe(OFF);
  });

  it('owes the law again after a compaction only while on', () => {
    expect(switchCompacted(ON).due).toBe('law-again');
    expect(switchCompacted(OFF)).toBe(OFF);
  });

  it('answers the model tool', () => {
    expect(toolLift(ON, { agentId: 'a1', reason: 'x', now: T })).toEqual({ deny: 'Only the main chat may lift god speed; report the reason to it instead.' });
    expect(toolLift(ON, { reason: '  ', now: T })).toEqual({ deny: 'god_speed_off needs a reason: what the user said, or why the phrase was no order.' });
    expect(toolLift(OFF, { reason: 'stop', now: T })).toEqual({ text: 'God speed is already off; nothing changed.', next: OFF });
    const long = 'r'.repeat(201);
    expect(toolLift(ON, { reason: long, now: T + 9 })).toEqual({ text: 'God speed is off. Ask the user at forks again.', next: { isOn: false, since: T + 9, by: 'model', reason: 'r'.repeat(200), requests: 2, due: null } });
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
