import type { GodSpeed, Who } from './switch';
import { switchOn } from './switch';
import { phraseMatches } from './phrase';

// What the model reads about god speed, as context added to a main-chat prompt or tool result (never the system
// prompt, which would rewrite the whole prompt cache), and the answer to a Skill call naming the god-speed skill.

const HOW_ON: Record<Exclude<Who, 'model'>, string> = { prompt: 'with this prompt', command: 'with /god-speed on', band: 'from the band above the prompt' };
const HOW_OFF: Record<Exclude<Who, 'model' | 'prompt'>, string> = { command: 'with /god-speed off', band: 'from the band above the prompt' };

/** The law's body: the skill file without its frontmatter. */
export function lawBody(skill: string): string {
  const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(skill);
  return (match === null ? skill : skill.slice(match[0].length)).trim();
}

export function lawLines(s: GodSpeed, law: string, again: boolean): string[] {
  const how = again || s.by === null || s.by === 'model' ? 'earlier in this chat' : HOW_ON[s.by];
  return [`God speed is on: the user turned it on ${how}. Its law follows and binds every request until god speed is lifted; do not load the god-speed skill.`, law];
}

export const STILL_ON = 'God speed is still on.';

export function liftLine(s: GodSpeed): string {
  const how = s.by === 'command' || s.by === 'band' ? ` ${HOW_OFF[s.by]}` : '';
  return `God speed is off: the user lifted it${how}. Ask the user at forks again.`;
}

/** The line the running turn owes at its next tool result: the law or the lift, never the still-on line. */
export function dueLines(s: GodSpeed, law: string): { lines: string[]; next: GodSpeed } {
  if (s.due === 'lift' && !s.isOn) return { lines: [liftLine(s)], next: { ...s, due: null } };
  if ((s.due === 'law' || s.due === 'law-again') && s.isOn) return { lines: lawLines(s, law, s.due === 'law-again'), next: { ...s, due: null } };
  return { lines: [], next: s.due === null ? s : { ...s, due: null } };
}

/**
 * A main-chat prompt: the user's own typed prompt (`isUser`) holding the phrase turns god speed on and carries the law;
 * every prompt while on carries the still-on line, or the law when due; the first after a user's lift carries the lift line.
 */
export function promptContext(s: GodSpeed, prompt: { text: string; isUser: boolean; now: number }, patterns: readonly RegExp[], law: string): { next: GodSpeed; context: string[] } {
  let next = s;
  if (!s.isOn && prompt.isUser && phraseMatches(prompt.text, patterns)) next = { ...switchOn(s, 'prompt', prompt.now) };
  if (next.isOn && prompt.isUser) next = { ...next, requests: next.requests + 1 };
  const due = dueLines(next, law);
  if (due.lines.length > 0) return { next: due.next, context: due.lines };
  return { next: due.next, context: next.isOn ? [STILL_ON] : [] };
}

/** The Skill tool's `skill` naming this law: `god-speed` or `{x}:god-speed`, a leading slash allowed. */
export function skillNamesGodSpeed(skill: unknown): boolean {
  return typeof skill === 'string' && /^\/?(?:[^:\s]+:)?god-speed$/i.test(skill.trim());
}

export function skillRefusal(s: GodSpeed): string {
  return s.isOn
    ? 'God speed is already on in this chat and its law is already in your context; nothing to load.'
    : 'Only the user turns god speed on: by typing the phrase, /god-speed on or the band above the prompt.';
}
