import { describe, expect, it } from 'vitest';
const HELD_LINE = "The standalone god-speed skill is installed too: this plugin answers /god-speed in its place and keeps it out of the model's skill list.\nTyped mid-turn, /god-speed waits for the turn to end; the band's lift works at once. Remove that skill's folder to make /god-speed immediate.";
import { agoText, commandRun, durationText, OFF, statusText, switchAnswered, switchCompacted, switchOff, switchOn, switchRead, toastText, toolLift, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 1_000_000;
const ON: GodSpeed = { isOn: true, since: T, by: 'prompt', reason: null, status: null, isUnread: false, requests: 2, told: 'on', hasLaw: true, restate: false };
const ENDED: GodSpeed = { ...ON, isOn: false, since: T + 9, by: 'model', reason: 'all 12 tests pass', status: 'resolved', isUnread: true, told: 'off' };
const BASE = { since: T, by: 'command', reason: null, requests: 2 } as const;

describe('switch', () => {
  it('reads a stored switch, and anything else as off', () => {
    expect(switchRead(ON)).toEqual(ON);
    expect(switchRead(ENDED)).toEqual(ENDED);
    const { status: _status, isUnread: _isUnread, ...before } = ON;
    expect(switchRead(before)).toEqual(ON);
    for (const bad of [undefined, null, 'on', { isOn: 'yes' }, { ...ON, by: 'agent' }, { ...ENDED, status: 'done' }, { ...ENDED, isUnread: 'yes' }, { ...ON, told: 'maybe' }, { ...ON, hasLaw: 'yes' }, { ...ON, restate: null }, { ...BASE, isOn: true, due: 'maybe' }, { ...BASE, isOn: true, due: null, told: 'on' }]) expect(switchRead(bad)).toEqual(OFF);
  });

  it.each([
    [true, T, null, 'on', false],
    [true, T, 'law', null, false],
    [true, T, 'law-again', 'on', true],
    [false, T, 'lift', 'on', false],
    [false, T, null, 'off', false],
    [false, null, null, null, false],
  ] as const)('reads the old shape: on %s, since %s, due %j as told %j, restate %s', (isOn, since, due, told, restate) => {
    expect(switchRead({ ...BASE, isOn, since, due })).toEqual({ ...BASE, isOn, since, status: null, isUnread: false, told, hasLaw: null, restate });
  });

  it('turns on keeping what the model was told, and leaves an on switch as it is', () => {
    expect(switchOn(OFF, 'band', T)).toEqual({ isOn: true, since: T, by: 'band', reason: null, status: null, isUnread: false, requests: 0, told: null, hasLaw: false, restate: false });
    expect(switchOn({ ...ENDED, restate: true }, 'command', T + 20)).toEqual({ isOn: true, since: T + 20, by: 'command', reason: null, status: null, isUnread: false, requests: 0, told: 'off', hasLaw: true, restate: true });
    expect(switchOn(ON, 'command', T + 5)).toBe(ON);
  });

  it('turns off: a user lift keeps what the model was told, the model end is the telling and stays unread', () => {
    expect(switchOff(ON, 'command', T + 1)).toEqual({ isOn: false, since: T + 1, by: 'command', reason: null, status: null, isUnread: false, requests: 2, told: 'on', hasLaw: true, restate: false });
    expect(switchOff({ ...ON, restate: true }, 'model', T + 9, 'all 12 tests pass', 'resolved')).toEqual(ENDED);
    expect(switchOff(OFF, 'band', T)).toBe(OFF);
  });

  it("the user's prompt after the model's end reads its outcome, once", () => {
    const read = switchAnswered(ENDED);
    expect(read).toEqual({ ...ENDED, isUnread: false });
    expect(switchAnswered(read)).toBe(read);
    expect(switchAnswered(ON)).toBe(ON);
  });

  it.each([
    ['on and told', ON, { ...ON, hasLaw: null, restate: true }],
    ['off and told off', { ...ON, isOn: false, told: 'off' }, { ...ON, isOn: false, told: 'off', hasLaw: null, restate: true }],
    ['never told', OFF, { ...OFF, hasLaw: null, restate: false }],
  ] as const)('a compaction %s: the law unknown, restated only once told', (_name, s, after) => {
    expect(switchCompacted(s as GodSpeed)).toEqual(after);
  });

  it('answers the model tool', () => {
    expect(toolLift(ON, { agentId: 'a1', status: 'resolved', reason: 'x', now: T })).toEqual({ deny: 'Only the main chat may end god speed; report the reason to it instead.' });
    for (const status of [undefined, 'done', 7]) expect(toolLift(ON, { status, reason: 'x', now: T })).toEqual({ deny: 'god_speed_off needs a status: resolved, blocked, lifted or not-an-order.' });
    expect(toolLift(ON, { status: 'blocked', reason: '  ', now: T })).toEqual({ deny: 'god_speed_off needs a reason: the one line the user reads beside the status.' });
    expect(toolLift(OFF, { status: 'lifted', reason: 'stop', now: T })).toEqual({ text: 'God speed is already off; nothing changed.', next: OFF });
    const long = 'r'.repeat(201);
    expect(toolLift(ON, { status: 'lifted', reason: long, now: T + 9 })).toEqual({ text: 'God speed is off. Ask the user at forks again.', next: { ...ENDED, reason: 'r'.repeat(200), status: 'lifted' } });
  });

  const LOGGED = { count: 1, lines: ['- R1 Port choice: Port 8080.', '- S2 · question: Which port? (meanwhile: 8080)'] };
  const REPORT = 'God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.\n- R1 Port choice: Port 8080.\n- S2 · question: Which port? (meanwhile: 8080)';
  const NO_RULINGS = 'No ruling logged since god speed went on: log each ruling you took with god_speed_ruling, a decision of one of its kinds, then end again; if you took none, end with noRulings true.';
  const BARE = 'God speed is off. Write the report now; from the next request on, ask the user at forks again.';
  it.each([
    ['resolved with a ruling', 'resolved', undefined, LOGGED, REPORT],
    ['blocked with a ruling', 'blocked', undefined, LOGGED, REPORT],
    ['resolved with no ruling', 'resolved', undefined, { count: 0, lines: [] }, null],
    ['blocked with only an older pinned item', 'blocked', undefined, { count: 0, lines: ['- S2 · question: Which port? (meanwhile: 8080)'] }, null],
    ['resolved with no ruling, noRulings "true" as a string', 'resolved', 'true', { count: 0, lines: [] }, null],
    ['resolved with no ruling and noRulings', 'resolved', true, { count: 0, lines: [] }, BARE],
    ['blocked, noRulings, an older pinned item', 'blocked', true, { count: 0, lines: ['- S2 · question: Which port? (meanwhile: 8080)'] }, 'God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.\n- S2 · question: Which port? (meanwhile: 8080)'],
    ['lifted with no ruling', 'lifted', undefined, { count: 0, lines: [] }, 'God speed is off. Ask the user at forks again.'],
    ['not-an-order with no ruling', 'not-an-order', undefined, { count: 0, lines: [] }, 'God speed is off. Ask the user at forks again.'],
    ['resolved with the rulings log unread', 'resolved', undefined, null, `${BARE} The rulings log could not be read: lead the report with the rulings you logged in this run and the questions still pinned.`],
    ['lifted with the rulings log unread', 'lifted', undefined, null, 'God speed is off. Ask the user at forks again.'],
  ] as const)('the model ends it %s', (_name, status, noRulings, end, text) => {
    expect(toolLift(ON, { status, reason: ' all 12 tests pass ', noRulings, now: T + 9 }, end)).toEqual(text === null ? { deny: NO_RULINGS } : { text, next: { ...ENDED, status } });
  });

  it.each([
    ['on', OFF, true, 'God speed on: the model decides every fork alone until the work ends or you lift it.', true],
    ['', OFF, true, 'God speed on: the model decides every fork alone until the work ends or you lift it.', true],
    ['ON ', OFF, false, 'Only the user turns god speed on, by typing /god-speed on.', false],
    ['', OFF, false, 'Only the user turns god speed on, by typing /god-speed on.', false],
    ['on', ON, true, 'God speed is already on.', true],
    ['off', ON, false, 'God speed off: the model asks you at forks again.', false],
    ['', ON, true, 'God speed off: the model asks you at forks again.', false],
    ['off', OFF, true, 'God speed is already off.', false],
    ['status', ON, false, 'God speed is on: for 12m, 2 requests.', true],
    ['status', ENDED, false, 'God speed is off: resolved 11m ago: all 12 tests pass', false],
    ['status', { ...ENDED, status: null }, false, 'God speed is off: lifted by the model 11m ago: all 12 tests pass', false],
    ['status', switchOff(ON, 'band', T + 9), false, 'God speed is off.', false],
    ['maybe', OFF, true, 'Usage: /god-speed [on|off|status|decisions]; bare /god-speed toggles.', false],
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
    expect([agoText(T, T + 59_000), agoText(T, T + 65 * 60_000)]).toEqual(['just now', '1h 05m ago']);
    expect(toastText(switchOff(ON, 'band', T))).toBe('○ God speed off, lifted by you');
    expect(toastText(switchOff(ON, 'model', T, 'user said stop'))).toBe('○ God speed off, lifted by the model: user said stop');
    expect((['resolved', 'blocked', 'lifted', 'not-an-order'] as const).map((status) => toastText(switchOff(ON, 'model', T, 'why', status)))).toEqual(['○ God speed off, resolved: why', '○ God speed off, blocked: why', '○ God speed off, lifted on your word: why', '○ God speed off, no order given: why']);
  });
});
