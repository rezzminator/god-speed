import { describe, expect, it } from 'vitest';
import { stateFileLine, stateFilePath } from '../plugins/god-speed/src/state-file';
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
});
