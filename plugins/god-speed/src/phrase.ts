// The phrase that turns god speed on when the user types it: god speed, godspeed, god-speed, gods speed,
// god of speed, goddess speed, any case. The option `phrases` replaces it.

export const DEFAULT_PHRASE = String.raw`\bgod(?:s|dess)?[\s-]*(?:of[\s-]+)?speed\b`;

/**
 * Each source compiled case-insensitively; one that does not compile is named in `bad` and left out. A blank source is
 * absent, never a pattern: it would match every prompt.
 */
export function phrasesCompile(sources: readonly string[]): { patterns: RegExp[]; bad: string[] } {
  const patterns: RegExp[] = [], bad: string[] = [];
  for (const source of sources) {
    if (source.trim() === '') continue;
    try { patterns.push(new RegExp(source, 'i')); }
    catch { bad.push(source); }
  }
  return { patterns, bad };
}

export function phraseMatches(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}
