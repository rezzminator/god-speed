import { describe, expect, it } from 'vitest';
import { stateFileLine, stateFileParse, stateFilePath } from '../plugins/god-speed/src/state-file';
import { OFF, switchOff, switchOn } from '../plugins/god-speed/src/switch';

describe('state file', () => {
  it.each([
    ['~/.local/state/god-speed/state.json', 's-1', '/h/.local/state/god-speed/state.s-1.json'],
    ['/var/gs/state', 'a/b c', '/var/gs/state.a_b_c'],
    ['rel/state.json', 'id', 'rel/state.id.json'],
  ])('%s for session %s is %s', (base, id, path) => {
    expect(stateFilePath(base, id, '/h/')).toBe(path);
  });

  it('refuses a home path without a home, and an empty session id', () => {
    expect(() => stateFilePath('~/x.json', 's', undefined)).toThrow('god-speed: the state file ~/x.json needs the home directory, which is not set');
    expect(() => stateFilePath('/x.json', '', '/h')).toThrow('god-speed: empty session id; cannot name the state file');
  });

  it('writes one JSON line per change', () => {
    const on = switchOn(OFF, 'command', Date.UTC(2026, 0, 2, 3, 4, 5));
    expect(stateFileLine(OFF)).toBe('{"version":1,"state":"off","since":null,"by":null,"status":null,"reason":null}\n');
    expect(stateFileLine(on)).toBe('{"version":1,"state":"on","since":"2026-01-02T03:04:05.000Z","by":"command","status":null,"reason":null}\n');
    expect(stateFileLine(switchOff(on, 'model', Date.UTC(2026, 0, 2, 3, 5)), )).toBe('{"version":1,"state":"off","since":"2026-01-02T03:05:00.000Z","by":"model","status":null,"reason":null}\n');
    expect(stateFileLine(switchOff(on, 'model', Date.UTC(2026, 0, 2, 3, 5), 'needs the key', 'blocked'))).toBe('{"version":1,"state":"off","since":"2026-01-02T03:05:00.000Z","by":"model","status":"blocked","reason":"needs the key"}\n');
  });

  const line = (over: Record<string, unknown>): string => JSON.stringify({ version: 1, state: 'on', since: '2026-01-02T03:04:05.000Z', by: 'band', status: null, reason: null, ...over });

  it('reads back the line it writes', () => {
    const on = switchOn(OFF, 'command', Date.UTC(2026, 0, 2, 3, 4, 5));
    expect(stateFileParse(stateFileLine(OFF))).toEqual({ isOn: false, since: null, by: null, status: null, reason: null });
    expect(stateFileParse(stateFileLine(on))).toEqual({ isOn: true, since: Date.UTC(2026, 0, 2, 3, 4, 5), by: 'command', status: null, reason: null });
    expect(stateFileParse(stateFileLine(switchOff(on, 'model', Date.UTC(2026, 0, 2, 3, 5), 'needs the key', 'blocked')))).toEqual({ isOn: false, since: Date.UTC(2026, 0, 2, 3, 5), by: 'model', status: 'blocked', reason: 'needs the key' });
  });

  it('the line of an ended session reads off and gives back the switch it carries', () => {
    const on = switchOn(OFF, 'band', Date.UTC(2026, 0, 2, 3, 4, 5));
    const text = stateFileLine({ ...OFF, since: Date.UTC(2026, 0, 2, 4) }, on);
    expect(text).toBe('{"version":1,"state":"off","since":"2026-01-02T04:00:00.000Z","by":null,"status":null,"reason":null,"kept":{"state":"on","since":"2026-01-02T03:04:05.000Z","by":"band","status":null,"reason":null}}\n');
    expect(stateFileParse(text)).toEqual({ isOn: true, since: Date.UTC(2026, 0, 2, 3, 4, 5), by: 'band', status: null, reason: null });
  });

  it.each([
    [line({ kept: { state: 'on', since: '2026-01-02T03:04:05.000Z', by: 'model', status: null, reason: null } }), 'on, but not by the user'],
    [line({ kept: 5 }), 'bad state'],
    ['', 'not JSON'],
    ['on', 'not JSON'],
    ['null', 'not a version 1 line'],
    ['[]', 'not a version 1 line'],
    [line({ version: 2 }), 'not a version 1 line'],
    [line({ state: 'yes' }), 'bad state'],
    [line({ since: 'yesterday' }), 'bad since'],
    [line({ since: 5 }), 'bad since'],
    [line({ by: 'agent' }), 'bad by'],
    [line({ status: 'done' }), 'bad status'],
    [line({ reason: 4 }), 'bad reason'],
    [line({ by: 'model' }), 'on, but not by the user'],
    [line({ by: null }), 'on, but not by the user'],
    [line({ since: null }), 'on, but not by the user'],
  ])('refuses %j: %s', (text, why) => {
    expect(() => stateFileParse(text)).toThrow(why);
  });
});
