import { describe, expect, it } from 'vitest';
import { skillListingWithout } from '../plugins/god-speed/src/skill-listing';

const HEAD = 'The following skills are available for use with the Skill tool:';
const STANDALONE = '- god-speed: Full autonomy, never stops to ask — load whenever the user\'s prompt says "god speed".';

describe('skillListingWithout', () => {
  it.each([
    ['first', [HEAD, '', STANDALONE, '- greet: Greets.', '- docs-kit:pdf: Reads PDFs.'], [HEAD, '', '- greet: Greets.', '- docs-kit:pdf: Reads PDFs.']],
    ['middle', [HEAD, '', '- greet: Greets.', STANDALONE, '- docs-kit:pdf: Reads PDFs.'], [HEAD, '', '- greet: Greets.', '- docs-kit:pdf: Reads PDFs.']],
    ['last, the text ending on it', [HEAD, '', '- greet: Greets.', STANDALONE], [HEAD, '', '- greet: Greets.']],
    ['last, a newline after it', [HEAD, '', '- greet: Greets.', STANDALONE, ''], [HEAD, '', '- greet: Greets.', '']],
    ['with a description on lines of its own', [HEAD, '', '- greet: Greets.', '- god-speed: Full autonomy.', 'TRIGGER — the phrase.', '- Not for a quote', '', 'Footer.'], [HEAD, '', '- greet: Greets.', '', 'Footer.']],
    ['bare', [HEAD, '', '- god-speed', '- greet: Greets.'], [HEAD, '', '- greet: Greets.']],
  ])('removes the god-speed entry, %s, and keeps every other byte', (_where, lines, expected) => {
    expect(skillListingWithout(lines.join('\n'), 'god-speed')).toBe(expected.join('\n'));
  });

  it('returns the listing itself when no entry is named exactly god-speed', () => {
    const text = [HEAD, '', '- acme:god-speed: A plugin skill.', '- god-speed-extra: Another.', '- greet: Says god-speed: once.', '  - god-speed: indented'].join('\n');
    expect(skillListingWithout(text, 'god-speed')).toBe(text);
    expect(skillListingWithout('', 'god-speed')).toBe('');
    expect(skillListingWithout('not a listing at all', 'god-speed')).toBe('not a listing at all');
  });
});
