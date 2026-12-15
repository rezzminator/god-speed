// The sticky: what the model would have asked the user, and the open threads only the user can close, pinned while the
// work goes on and taken off once the user answers. Every rule is here; the adapter stores the value ($.state, kept
// with the transcript), offers the two tools and draws the pane.

import type { GodSpeedSticky, GodSpeedStickyItem, GodSpeedStickyKind } from '../contract';

export type { GodSpeedSticky, GodSpeedStickyItem };
export type StickyKind = GodSpeedStickyKind;

export const STICKY_EMPTY: GodSpeedSticky = { next: 1, items: [] };
export const TEXT_MAX = 300;
export const RULING_MAX = 200;
export const OUTCOME_MAX = 200;
export const NAME_MAX = 40;
export const NAME_WORDS = 4;

const KINDS: readonly unknown[] = ['question', 'thread'];
/** A ruling's verdict as the user gave it; the rulings log reads the same two words. */
export const VERDICTS: readonly unknown[] = ['kept', 'flipped'];

function isItem(value: unknown): value is GodSpeedStickyItem {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return Number.isInteger(v.id) && (v.id as number) >= 1 && KINDS.includes(v.kind) && typeof v.text === 'string'
    && (v.ruling === undefined || typeof v.ruling === 'string') && typeof v.at === 'number';
}

/** A stored value as the sticky, or empty when it is absent or not one: a bad value never shows a half-read list. */
export function stickyRead(value: unknown): GodSpeedSticky {
  if (typeof value !== 'object' || value === null) return STICKY_EMPTY;
  const v = value as Record<string, unknown>;
  if (!Number.isInteger(v.next) || (v.next as number) < 1 || !Array.isArray(v.items) || !v.items.every(isItem)) return STICKY_EMPTY;
  const items = v.items as GodSpeedStickyItem[];
  if (items.some((item) => item.id >= (v.next as number)) || new Set(items.map((item) => item.id)).size !== items.length) return STICKY_EMPTY;
  return { next: v.next as number, items };
}

/** The two tools are offered while god speed is on, or while items pinned under it still wait to be taken off. */
export function stickyOffered(isOn: boolean, s: GodSpeedSticky): boolean {
  return isOn || s.items.length > 0;
}

export function stickyIdText(id: number): string {
  return `S${id}`;
}

export function stickyCountText(n: number): string {
  return `${n} on the sticky`;
}

/** An item's heading in the pane: `S2 · question`. */
export function stickyHeading(item: GodSpeedStickyItem): string {
  return `${stickyIdText(item.id)} · ${item.kind}`;
}

const SUB_AGENT = 'Only the main chat keeps the sticky; return the question to your parent instead.';

/** Characters as the model counts them: code points, so an emoji is one. */
export function length(text: string): number {
  return Array.from(text).length;
}

/** A trimmed string field: '' when absent or not a string. */
export function field(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** The deny for a ruling's trimmed, non-empty name that is too long in words or characters; null when it fits. */
export function nameDeny(name: string): string | null {
  if (name.split(/\s+/).length > NAME_WORDS) return `name is over ${NAME_WORDS} words; shorten it.`;
  if (length(name) > NAME_MAX) return `name is over ${NAME_MAX} characters; shorten it.`;
  return null;
}

/** `god_speed_sticky_add`: pins one item while god speed is on; a sub-agent, an off switch and a bad field are refused. */
export function stickyAdd(s: GodSpeedSticky, call: { agentId?: string; isOn: boolean; kind: unknown; text: unknown; ruling: unknown; name?: unknown; now: number }): { deny: string } | { text: string; next: GodSpeedSticky } {
  if (call.agentId !== undefined) return { deny: SUB_AGENT };
  if (!call.isOn) return { deny: 'God speed is off: ask the user in your reply instead of pinning it.' };
  if (!KINDS.includes(call.kind)) return { deny: 'kind is "question" or "thread".' };
  const text = field(call.text), ruling = field(call.ruling), name = field(call.name);
  if (text === '') return { deny: 'god_speed_sticky_add needs text: the question you would ask, or the open thread.' };
  if (length(text) > TEXT_MAX) return { deny: `text is over ${TEXT_MAX} characters; shorten it.` };
  if (length(ruling) > RULING_MAX) return { deny: `ruling is over ${RULING_MAX} characters; shorten it.` };
  if (ruling !== '' && name === '') return { deny: "god_speed_sticky_add needs name with a ruling: the ruling's short name, 4 words at most." };
  const bad = name === '' ? null : nameDeny(name);
  if (bad !== null) return { deny: bad };
  const item: GodSpeedStickyItem = { id: s.next, kind: call.kind as StickyKind, text, ...(ruling === '' ? {} : { ruling }), at: call.now };
  const next = { next: s.next + 1, items: [...s.items, item] };
  return { text: `Pinned ${stickyIdText(item.id)}; ${stickyCountText(next.items.length)}.`, next };
}

/** `god_speed_sticky_remove`: takes one item off once the user answered it; an unknown id names the open ones. */
/** `verdict`, kept or flipped, is owed for an item that carried a ruling: the rulings log records the user's call. */
export function stickyRemove(s: GodSpeedSticky, call: { agentId?: string; id: unknown; outcome: unknown; verdict?: unknown }): { deny: string } | { text: string; next: GodSpeedSticky } {
  if (call.agentId !== undefined) return { deny: SUB_AGENT };
  const outcome = field(call.outcome);
  if (outcome === '') return { deny: "god_speed_sticky_remove needs an outcome: how the user's answer was applied, or why the thread closed." };
  if (length(outcome) > OUTCOME_MAX) return { deny: `outcome is over ${OUTCOME_MAX} characters; shorten it.` };
  const open = s.items.length === 0 ? 'the sticky is empty' : `open: ${s.items.map((item) => stickyIdText(item.id)).join(', ')}`;
  const id = call.id;
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) return { deny: `id is an item's number, 3 for S3; ${open}.` };
  const item = s.items.find((each) => each.id === id);
  if (item === undefined) return { deny: `${stickyIdText(id)} is not on the sticky; ${open}.` };
  if (call.verdict !== undefined && !VERDICTS.includes(call.verdict)) return { deny: 'verdict is "kept" or "flipped".' };
  if (item.ruling !== undefined && call.verdict === undefined) return { deny: `${stickyIdText(id)} carried a ruling: say whether the user kept it or flipped it, verdict "kept" or "flipped".` };
  const next = { ...s, items: s.items.filter((item) => item.id !== id) };
  const left = next.items.length === 0 ? 'the sticky is empty' : stickyCountText(next.items.length);
  return { text: `Took ${stickyIdText(id)} off; ${left}.`, next };
}

/** What the model is told of its sticky after a compaction: the open items, so it still knows what it pinned; none when empty. */
export function stickyLines(s: GodSpeedSticky): string[] {
  if (s.items.length === 0) return [];
  const items = s.items.map((item) => `- ${stickyHeading(item)}: ${item.text}${item.ruling === undefined ? '' : ` (meanwhile: ${item.ruling})`}`);
  return [['Still on the sticky, waiting on the user; take each off with god_speed_sticky_remove once the user answers it:', ...items].join('\n')];
}
