import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE_FILE, ENV, resolveOptions } from '../plugins/god-speed/src/options';
import { DEFAULT_PHRASE } from '../plugins/god-speed/src/phrase';

const shape = (o: ReturnType<typeof resolveOptions>) => ({ ...o, patterns: o.patterns.map((p) => p.source) });

describe('options', () => {
  it('defaults', () => {
    expect(shape(resolveOptions({}))).toEqual({ patterns: [DEFAULT_PHRASE], band: 'always', motion: true, statusLine: false, stateFile: DEFAULT_STATE_FILE, errors: [] });
  });

  it('every option has its variable', () => {
    expect(ENV).toEqual({ phrases: 'GOD_SPEED_PHRASES', band: 'GOD_SPEED_BAND', motion: 'GOD_SPEED_MOTION', statusLine: 'GOD_SPEED_STATUS_LINE', stateFile: 'GOD_SPEED_STATE_FILE' });
  });

  it('variable over option over default; blank variable is absent', () => {
    const options = { phrases: ['full send'], band: 'on', motion: false, statusLine: 'true', stateFile: '' };
    expect(shape(resolveOptions(options, { GOD_SPEED_BAND: '  ' }))).toEqual({ patterns: ['full send'], band: 'on', motion: false, statusLine: true, stateFile: '', errors: [] });
    expect(shape(resolveOptions(options, { GOD_SPEED_PHRASES: '["a", "b"]', GOD_SPEED_BAND: 'NEVER', GOD_SPEED_MOTION: '1', GOD_SPEED_STATUS_LINE: '0', GOD_SPEED_STATE_FILE: '/s.json' })))
      .toEqual({ patterns: ['a', 'b'], band: 'never', motion: true, statusLine: false, stateFile: '/s.json', errors: [] });
    expect(shape(resolveOptions({}, { GOD_SPEED_PHRASES: 'x\n y \n' })).patterns).toEqual(['x', 'y']);
  });

  it('names a bad value and keeps the default', () => {
    expect(shape(resolveOptions({ phrases: ['(', 'ok'], band: 'sometimes', motion: 'maybe' }, { GOD_SPEED_STATUS_LINE: 'yes' }))).toEqual({
      patterns: ['ok'], band: 'always', motion: true, statusLine: false, stateFile: DEFAULT_STATE_FILE,
      errors: ['option phrases "(" ignored: not a regular expression', 'option band "sometimes" ignored: use always, on or never', 'option motion "maybe" ignored: use true, false, 1 or 0', 'GOD_SPEED_STATUS_LINE "yes" ignored: use true, false, 1 or 0'],
    });
    expect(shape(resolveOptions({ phrases: [1] })).patterns).toEqual([DEFAULT_PHRASE]);
    expect(shape(resolveOptions({ phrases: ['('] })).patterns).toEqual([DEFAULT_PHRASE]);
  });

  it('skips a blank phrase, which would match every prompt', () => {
    expect(shape(resolveOptions({ phrases: ['', ' ', 'ok'] })).patterns).toEqual(['ok']);
    const blank = shape(resolveOptions({ phrases: [''] }));
    expect([blank.patterns, blank.errors]).toEqual([[DEFAULT_PHRASE], []]);
    expect(shape(resolveOptions({}, { GOD_SPEED_PHRASES: '["", "ok"]' })).patterns).toEqual(['ok']);
  });
});
