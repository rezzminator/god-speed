import { describe, expect, it } from 'vitest';
import { DEFAULT_STATE_FILE, ENV, resolveOptions } from '../plugins/god-speed/src/options';
import { DEFAULT_PHRASE } from '../plugins/god-speed/src/phrase';

const shape = (o: ReturnType<typeof resolveOptions>) => ({ ...o, patterns: o.patterns.map((p) => p.source) });

describe('options', () => {
  it('defaults', () => {
    expect(shape(resolveOptions({}))).toEqual({ patterns: [DEFAULT_PHRASE], band: 'always', color: 'warning', motion: true, statusLine: false, stateFile: DEFAULT_STATE_FILE, errors: [] });
  });

  it('every option has its variable', () => {
    expect(ENV).toEqual({ phrases: 'GOD_SPEED_PHRASES', band: 'GOD_SPEED_BAND', color: 'GOD_SPEED_COLOR', motion: 'GOD_SPEED_MOTION', statusLine: 'GOD_SPEED_STATUS_LINE', stateFile: 'GOD_SPEED_STATE_FILE' });
  });

  it('variable over option over default; blank variable is absent', () => {
    const options = { phrases: ['full send'], band: 'on', color: 'warning', motion: false, statusLine: 'true', stateFile: '' };
    expect(shape(resolveOptions(options, { GOD_SPEED_BAND: '  ' }))).toEqual({ patterns: ['full send'], band: 'on', color: 'warning', motion: false, statusLine: true, stateFile: '', errors: [] });
    expect(shape(resolveOptions(options, { GOD_SPEED_PHRASES: '["a", "b"]', GOD_SPEED_BAND: 'NEVER', GOD_SPEED_MOTION: '1', GOD_SPEED_STATUS_LINE: '0', GOD_SPEED_STATE_FILE: '/s.json' })))
      .toEqual({ patterns: ['a', 'b'], band: 'never', color: 'warning', motion: true, statusLine: false, stateFile: '/s.json', errors: [] });
    expect(shape(resolveOptions({}, { GOD_SPEED_PHRASES: 'x\n y \n' })).patterns).toEqual(['x', 'y']);
  });

  it('names a bad value and keeps the default', () => {
    expect(shape(resolveOptions({ phrases: ['(', 'ok'], band: 'sometimes', motion: 'maybe' }, { GOD_SPEED_STATUS_LINE: 'yes' }))).toEqual({
      patterns: ['ok'], band: 'always', color: 'warning', motion: true, statusLine: false, stateFile: DEFAULT_STATE_FILE,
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

  const HINT = 'use a theme colour name (suggestion, remember, success, error, warning, merged, claude, permission, planMode, autoAccept, promptBorder, bashBorder, ide) or a hex colour such as #ffb000';
  it.each([
    [{}, {}, 'warning'],
    [{ color: 'claude' }, {}, 'claude'],
    [{ color: ' claude ' }, {}, 'claude'],
    [{ color: 'claude' }, { GOD_SPEED_COLOR: 'ide' }, 'ide'],
    [{ color: 'claude' }, { GOD_SPEED_COLOR: '  ' }, 'claude'],
    [{}, { GOD_SPEED_COLOR: '#FB0' }, '#ffbb00'],
    [{ color: '#12ABef' }, {}, '#12abef'],
  ])('color %j %j resolves to %s', (options, env, color) => {
    expect([resolveOptions(options, env).color, resolveOptions(options, env).errors]).toEqual([color, []]);
  });

  it.each([
    [{ color: 'text' }, {}, 'option color "text"'],
    [{ color: 'green' }, {}, 'option color "green"'],
    [{ color: '#12' }, {}, 'option color "#12"'],
    [{ color: '#12345g' }, {}, 'option color "#12345g"'],
    [{ color: 7 }, {}, 'option color 7'],
    [{ color: 'claude' }, { GOD_SPEED_COLOR: 'Claude' }, 'GOD_SPEED_COLOR "Claude"'],
  ])('color %j %j names the bad value and keeps the default', (options, env, label) => {
    const out = resolveOptions(options, env);
    expect([out.color, out.errors]).toEqual(['warning', [`${label} ignored: ${HINT}`]]);
  });
});
