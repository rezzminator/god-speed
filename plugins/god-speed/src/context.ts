import type { GodSpeed, Who } from './switch';
import { switchAnswered, switchOn } from './switch';
import { phraseMatches } from './phrase';
import { RULINGS_EMPTY, rulingLines, rulingMeanwhile, type RulingsLog } from './rulings';
import { STICKY_EMPTY, stickyLines, type GodSpeedSticky } from './sticky';
import { TOOL_TEXT } from './tools';

// What the model reads about god speed, as context added to a main-chat prompt or tool result (never the system
// prompt, which would rewrite the whole prompt cache), and the answer to a Skill call naming the god-speed skill.

const HOW_ON: Record<Exclude<Who, 'model'>, string> = { prompt: 'with this prompt', command: 'with /god-speed on', band: 'from the band above the prompt' };
const HOW_OFF: Record<Exclude<Who, 'model' | 'prompt'>, string> = { command: 'with /god-speed off', band: 'from the band above the prompt' };

/** The law's body: the skill file without its frontmatter. */
export function lawBody(skill: string): string {
  const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(skill);
  return (match === null ? skill : skill.slice(match[0].length)).trim();
}

function howOn(s: GodSpeed): string {
  return s.by === null || s.by === 'model' ? 'earlier in this chat' : HOW_ON[s.by];
}

export function lawLines(s: GodSpeed, law: string, again: boolean): string[] {
  const how = again ? 'earlier in this chat' : howOn(s);
  return [`God speed is on: the user turned it on ${how}. Its law follows and binds until god speed ends; do not load the god-speed skill.`, law];
}

export function liftLine(s: GodSpeed): string {
  const how = s.by === 'command' || s.by === 'band' ? ` ${HOW_OFF[s.by]}` : '';
  return `God speed is off: the user lifted it${how}. Ask the user at forks again.`;
}

/** On, and the model was last told otherwise or its knowledge went through a summary since. */
function onOwed(s: GodSpeed): boolean {
  return s.isOn && (s.told !== 'on' || s.restate);
}

/** Whether the switch owes the model a line: on or off differs from what it was last told, or a compaction restates it. */
export function lineOwed(s: GodSpeed): boolean {
  return onOwed(s) || (!s.isOn && (s.told === 'on' || s.restate));
}

/** Whether wording the owed line needs the model's context read: an on line is owed and the law's presence is unknown. */
export function lawLookNeeded(s: GodSpeed): boolean {
  return onOwed(s) && s.hasLaw === null;
}

/**
 * The line the switch owes the model, edge-triggered: the law only when it is not in the context (`lawInContext`, the
 * resolved `hasLaw`), one short line when it is, nothing when the model already knows. A restate after a compaction
 * also lists the open sticky items and the live rulings, so the model still knows what it pinned and decided; a chat
 * never told about the switch, which may have logged with god speed off, gets those lists alone.
 */
export function owedLines(s: GodSpeed, law: string, lawInContext: boolean, sticky: GodSpeedSticky = STICKY_EMPTY, rulings: RulingsLog = RULINGS_EMPTY): { lines: string[]; next: GodSpeed } {
  const owed = switchOwedLines(s, law, lawInContext);
  const isUntold = !s.isOn && s.told === null;
  if (!s.restate || (owed.lines.length === 0 && !isUntold)) return owed;
  const lines = [...owed.lines, ...stickyLines(sticky, (item) => rulingMeanwhile(rulings, item)), ...rulingLines(rulings, sticky)];
  return { lines, next: { ...owed.next, restate: false } };
}

function switchOwedLines(s: GodSpeed, law: string, lawInContext: boolean): { lines: string[]; next: GodSpeed } {
  if (onOwed(s)) {
    const next: GodSpeed = { ...s, told: 'on', hasLaw: true, restate: false };
    if (!lawInContext) return { lines: lawLines(s, law, s.told === 'on'), next };
    if (s.told !== 'on') return { lines: [`God speed is on again: the user turned it on ${howOn(s)}. Its law, given earlier in this chat, binds until god speed ends.`], next };
    return { lines: ['God speed is still on: its law, given earlier in this chat, still binds.'], next };
  }
  if (!s.isOn && s.told === 'on') return { lines: [liftLine(s)], next: { ...s, told: 'off', restate: false } };
  if (!s.isOn && s.told === 'off' && s.restate) return { lines: ['God speed is off. Ask the user at forks.'], next: { ...s, restate: false } };
  return { lines: [], next: s };
}

/** A main-chat prompt's effect on the switch: the user's own typed prompt (`isUser`) holding the phrase turns it on, counts while on, and off reads the model's outcome. */
export function promptSwitch(s: GodSpeed, prompt: { text: string; isUser: boolean; now: number }, patterns: readonly RegExp[]): GodSpeed {
  let next = s;
  if (!s.isOn && prompt.isUser && phraseMatches(prompt.text, patterns)) next = switchOn(s, 'prompt', prompt.now);
  if (next.isOn && prompt.isUser) next = { ...next, requests: next.requests + 1 };
  if (!next.isOn && prompt.isUser) next = switchAnswered(next);
  return next;
}

/** A main-chat prompt: the switch after it, and the line it owes; `lawFound` stands for `hasLaw` when that is unknown. */
export function promptContext(s: GodSpeed, prompt: { text: string; isUser: boolean; now: number }, patterns: readonly RegExp[], law: string, lawFound: boolean, sticky: GodSpeedSticky = STICKY_EMPTY, rulings: RulingsLog = RULINGS_EMPTY): { next: GodSpeed; context: string[] } {
  const next = promptSwitch(s, prompt, patterns);
  const owed = owedLines(next, law, next.hasLaw ?? lawFound, sticky, rulings);
  return { next: owed.next, context: owed.lines };
}

/** What the context is searched for: the law body's first line over 80 characters, exact; '' when it has none. */
export function lawNeedle(law: string): string {
  return law.split(/\r?\n/).find((line) => line.length > 80) ?? '';
}

/** Whether a text block, or text nested in a tool result, of any message holds `needle`; an empty needle is never found. */
export function messagesHoldText(messages: readonly unknown[], needle: string): boolean {
  if (needle === '') return false;
  const holds = (block: unknown): boolean => {
    if (typeof block !== 'object' || block === null) return false;
    const b = block as { type?: unknown; text?: unknown; content?: unknown };
    if (b.type === 'text') return typeof b.text === 'string' && b.text.includes(needle);
    if (b.type !== 'tool_result') return false;
    return typeof b.content === 'string' ? b.content.includes(needle) : Array.isArray(b.content) && b.content.some(holds);
  };
  return messages.some((m) => {
    const content = typeof m === 'object' && m !== null ? (m as { content?: unknown }).content : undefined;
    return typeof content === 'string' ? content.includes(needle) : Array.isArray(content) && content.some(holds);
  });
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

/** A main-chat AskUserQuestion call under god speed is refused, its fork the model's to decide, and to log when it is a ruling; null lets it run. */
export function askRefusal(s: GodSpeed, agentId: string | undefined): string | null {
  return s.isOn && agentId === undefined ? TOOL_TEXT.ask : null;
}
