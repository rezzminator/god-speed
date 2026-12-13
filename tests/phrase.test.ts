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
  ])('%j matches: %s', (text, expected) => {
    expect(phraseMatches(text, patterns)).toBe(expected);
  });

  it('names a source that does not compile and keeps the rest', () => {
    const out = phrasesCompile(['(', 'go fast']);
    expect([out.bad, out.patterns.map((p) => `${p.source}/${p.flags}`)]).toEqual([['('], ['go fast/i']]);
  });
});
