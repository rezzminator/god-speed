// The phrase that turns god speed on when the user types it: god speed, godspeed, god-speed, gods speed,
// god of speed, goddess speed, any case, opening or closing the prompt. The option `phrases` replaces it.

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

/** What may stand beside the phrase at a line's edge: spaces, punctuation, symbols. */
const EDGE = /^[\s\p{P}\p{S}]*$/u;

/**
 * Whether the prompt gives the phrase as an order: a match opening or closing the prompt's first or last non-blank line,
 * only spaces, punctuation or symbols between it and that edge, on a line that does not end in a question mark. Inside a
 * sentence or a question it is talk about god speed, never an order; only the edge side is checked, so a first line
 * opening on the phrase ("God speed is broken, fix it.") counts as an order.
 */
export function phraseMatches(text: string, patterns: readonly RegExp[]): boolean {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const edges = (lines.length === 0 ? [] : [...new Set([lines[0]!, lines[lines.length - 1]!])]).filter((line) => !line.trimEnd().endsWith('?'));
  return patterns.some((pattern) => {
    const every = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    return edges.some((line) => [...line.matchAll(every)].some((m) => EDGE.test(line.slice(0, m.index)) || EDGE.test(line.slice(m.index + m[0].length))));
  });
}
