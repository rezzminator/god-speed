import { describe, expect, it } from 'vitest';
import { DEFAULT_PHRASE, phraseMatches, phrasesCompile } from '../plugins/god-speed/src/phrase';

const patterns = phrasesCompile([DEFAULT_PHRASE]).patterns;

describe('phrase', () => {
  it.each([
    ['fix the build, god speed', true],
    ['Godspeed.', true],
    ['GOD-SPEED', true],
    ['gods speed', true],
    ['god of speed', true],
    ['goddess speed', true],
    ['god  -  speed', true],
    ['good speed', false],
    ['speed of god', false],
    ['godspeeding', false],
    ['demigod speed', false],
    ['GOD SPEED', true],
    ['Migrate the export.\nKeep the old route.\nGOD SPEED', true],
    ['do the migration. Godspeed.', true],
    ['GOD SPEED take it all the way till the end, production quality', true],
    ['fix both and push, god speed', true],
    ['fix it, god speed\n\nError: ENOENT at build.ts:4', true],
    ['How does god speed gets carryed over in compaction, which field is it?', false],
    ['what does god speed do?', false],
    ['the god speed plugin hides its tools, fix its hook', false],
    ['is god-speed on right now?', false],
    ['first line\nthe middle line says god speed\nlast line', false],
    ['   ', false],
    ['god speed: what is it?', false],
    ['god speed?', false],
    ['what does it do?\nfix both, god speed', true],
  ])('%j matches: %s', (text, expected) => {
    expect(phraseMatches(text, patterns)).toBe(expected);
  });

  it.each([
    ['ship it, go fast', true],
    ['go fast: ship it', true],
    ['should we go fast here?', false],
  ])('a phrase from the option counts only opening or closing a line: %j %s', (text, expected) => {
    expect(phraseMatches(text, phrasesCompile(['go fast']).patterns)).toBe(expected);
  });

  it('names a source that does not compile and keeps the rest', () => {
    const out = phrasesCompile(['(', 'go fast']);
    expect([out.bad, out.patterns.map((p) => `${p.source}/${p.flags}`)]).toEqual([['('], ['go fast/i']]);
  });
});
