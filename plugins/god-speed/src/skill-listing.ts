// The model's skill listing without one named entry: the standalone god-speed skill, which this plugin supersedes.
// Every other byte stays as it was, so the prompt cache holds; a listing with no such entry comes back unchanged.
// Only what removing one entry needs: an entry is its `- name` line and the description lines after it.

/** The name an entry line lists: `- name: description`, `- plugin:name: description`, or a bare `- name`. */
function entryName(line: string): string | undefined {
  return /^- (\S+?)(?::\s|:$|$)/.exec(line)?.[1];
}

/**
 * The listing without the entry named exactly `name`: its `- name` line and the description lines that follow it,
 * up to a blank line or the next entry.
 */
export function skillListingWithout(text: string, name: string): string {
  const lines = text.split('\n');
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (entryName(line) !== name) {
      kept.push(line);
      continue;
    }
    while (i + 1 < lines.length) {
      const next = lines[i + 1] ?? '';
      if (next.trim() === '' || entryName(next) !== undefined) break;
      i += 1;
    }
  }
  return kept.length === lines.length ? text : kept.join('\n');
}
