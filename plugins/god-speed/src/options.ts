import type { BandMode } from './band';
import { COLOR_HINT, colorParse, DEFAULT_COLOR } from './color';
import { DEFAULT_PHRASE, phrasesCompile } from './phrase';

// The plugin's `userConfig`. Every option is also the variable `GOD_SPEED_{OPTION}`: the variable beats the option,
// the option beats the default; a variable unset or blank is absent; a bad value is named in `errors` and the default
// applies. Booleans read 1, 0, true or false in any case; `phrases` takes a JSON array or one expression per line.
// No option or variable turns god speed on.

export const ENV = {
  phrases: 'GOD_SPEED_PHRASES',
  band: 'GOD_SPEED_BAND',
  color: 'GOD_SPEED_COLOR',
  motion: 'GOD_SPEED_MOTION',
  statusLine: 'GOD_SPEED_STATUS_LINE',
  stateFile: 'GOD_SPEED_STATE_FILE',
} as const;

export type EnvValues = Readonly<Partial<Record<(typeof ENV)[keyof typeof ENV], string | undefined>>>;

export type Options = { patterns: RegExp[]; band: BandMode; color: string; motion: boolean; statusLine: boolean; stateFile: string; errors: string[] };

export const DEFAULT_STATE_FILE = '~/.local/state/god-speed/state.json';

function decide(options: Readonly<Record<string, unknown>>, env: EnvValues, name: keyof typeof ENV): { raw: unknown; label: string; fromEnv: boolean } {
  const set = env[ENV[name]];
  if (set !== undefined && set.trim() !== '') return { raw: set, label: ENV[name], fromEnv: true };
  return { raw: options[name], label: `option ${name}`, fromEnv: false };
}

function flag(d: { raw: unknown; label: string }, fallback: boolean, errors: string[]): boolean {
  const v = typeof d.raw === 'string' ? d.raw.trim().toLowerCase() : d.raw;
  if (v === undefined || v === '') return fallback;
  if (v === true || v === 'true' || v === '1') return true;
  if (v === false || v === 'false' || v === '0') return false;
  errors.push(`${d.label} ${JSON.stringify(d.raw)} ignored: use true, false, 1 or 0`);
  return fallback;
}

function list(d: { raw: unknown; fromEnv: boolean }): unknown {
  if (!d.fromEnv || typeof d.raw !== 'string') return d.raw;
  const text = d.raw.trim();
  if (text.startsWith('[')) {
    try { return JSON.parse(text) as unknown; }
    catch { return d.raw; }
  }
  return text.split('\n').map((line) => line.trim()).filter((line) => line !== '');
}

export function resolveOptions(options: Readonly<Record<string, unknown>>, env: EnvValues = {}): Options {
  const errors: string[] = [];
  const phrases = decide(options, env, 'phrases');
  const value = list(phrases);
  let patterns = phrasesCompile([DEFAULT_PHRASE]).patterns;
  if (Array.isArray(value) && value.length > 0) {
    if (value.every((v) => typeof v === 'string')) {
      const compiled = phrasesCompile(value as string[]);
      for (const bad of compiled.bad) errors.push(`${phrases.label} ${JSON.stringify(bad)} ignored: not a regular expression`);
      if (compiled.patterns.length > 0) patterns = compiled.patterns;
    } else errors.push(`${phrases.label} ${JSON.stringify(phrases.raw)} ignored: use a list of regular expressions`);
  } else if (value !== undefined && !(Array.isArray(value) && value.length === 0)) errors.push(`${phrases.label} ${JSON.stringify(phrases.raw)} ignored: use a list of regular expressions`);

  const bandRaw = decide(options, env, 'band');
  const word = typeof bandRaw.raw === 'string' ? bandRaw.raw.trim().toLowerCase() : bandRaw.raw;
  let band: BandMode = 'always';
  if (word === 'always' || word === 'on' || word === 'never') band = word;
  else if (word !== undefined && word !== '') errors.push(`${bandRaw.label} ${JSON.stringify(bandRaw.raw)} ignored: use always, on or never`);

  const colorRaw = decide(options, env, 'color');
  let color = DEFAULT_COLOR;
  if (typeof colorRaw.raw === 'string' && colorRaw.raw.trim() === '') { /* blank is absent */ }
  else if (colorRaw.raw !== undefined) {
    const parsed = colorParse(colorRaw.raw);
    if (parsed === undefined) errors.push(`${colorRaw.label} ${JSON.stringify(colorRaw.raw)} ignored: ${COLOR_HINT}`);
    else color = parsed;
  }

  const file = decide(options, env, 'stateFile');
  let stateFile = DEFAULT_STATE_FILE;
  if (typeof file.raw === 'string') stateFile = file.raw.trim();
  else if (file.raw !== undefined) errors.push(`${file.label} ${JSON.stringify(file.raw)} ignored: use a path, or empty for no file`);

  return { patterns, band, color, motion: flag(decide(options, env, 'motion'), true, errors), statusLine: flag(decide(options, env, 'statusLine'), false, errors), stateFile, errors };
}
