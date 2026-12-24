// The sticky: what the model would have asked the user, or an open thread only the user can close, pinned with the
// ruling it went with meanwhile and taken off once the user answers. Every rule is here; the adapter stores the value
// ($.state, kept with the transcript), runs the tools and draws the pane.

import type { GodSpeedSticky, GodSpeedStickyItem } from '../contract';
import { ANSWER_TOOL, OUTCOME_MAX, TOOL_TEXT, VERDICTS } from './tools';

export type { GodSpeedSticky, GodSpeedStickyItem };

export const STICKY_EMPTY: GodSpeedSticky = { next: 1, items: [] };

const KINDS: readonly unknown[] = ['question', 'thread'];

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

export function stickyIdText(id: number): string {
  return `S${id}`;
}

export function stickyCountText(n: number): string {
  return `${n} on the sticky`;
}

/** `1 needs you`, `3 need you`: the count as the person reads it. */
export function needText(n: number): string {
  return `${n} need${n === 1 ? 's' : ''} you`;
}

/** `3 to review`: the standing decisions no question waits on. */
export function toReviewText(n: number): string {
  return `${n} to review`;
}

/** What is left for the person: `2 need you · 9 to review`, or that nothing is. */
export function waitingText(w: { needing: number; toReview: number }): string {
  if (w.needing === 0 && w.toReview === 0) return 'Nothing waits on you';
  return [...(w.needing === 0 ? [] : [needText(w.needing)]), ...(w.toReview === 0 ? [] : [toReviewText(w.toReview)])].join(' · ');
}

/** An item's heading as the model reads it: `S2 · question`. */
export function stickyHeading(item: GodSpeedStickyItem): string {
  return `${stickyIdText(item.id)} · ${item.kind}`;
}

/** Characters as the model counts them: code points, so an emoji is one. */
export function length(text: string): number {
  return Array.from(text).length;
}

/** A trimmed string field: '' when absent or not a string. */
export function field(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Pins the question a ruling was logged with, holding what the ruling did as `ruling` (the pane reads the rest from the log); the caller (`rulingCheck`) validated both. */
export function stickyAdd(s: GodSpeedSticky, call: { question: string; ruling: string; now: number }): { item: GodSpeedStickyItem; next: GodSpeedSticky } {
  const item: GodSpeedStickyItem = { id: s.next, kind: 'question', text: call.question, ruling: call.ruling, at: call.now };
  return { item, next: { next: s.next + 1, items: [...s.items, item] } };
}

/** The sticky without the items the user's Reset cleared, its numbering going on; `s` itself when it holds none of them. */
export function stickyCleared(s: GodSpeedSticky, ids: readonly number[]): GodSpeedSticky {
  const items = s.items.filter((item) => !ids.includes(item.id));
  return items.length === s.items.length ? s : { ...s, items };
}

/** `god_speed_answer`: takes one item off once the user answered it, god speed on or off; an unknown id names the open ones. */
/** `verdict`, kept or flipped, is owed for an item that carried a ruling: the rulings log records the user's call. */
export function stickyRemove(s: GodSpeedSticky, call: { agentId?: string; id: unknown; outcome: unknown; verdict?: unknown; cleared?: readonly number[] }): { deny: string } | { text: string; next: GodSpeedSticky } {
  if (call.agentId !== undefined) return { deny: TOOL_TEXT.answerSubAgent };
  const outcome = field(call.outcome);
  if (outcome === '') return { deny: TOOL_TEXT.answerNoOutcome };
  if (length(outcome) > OUTCOME_MAX) return { deny: TOOL_TEXT.over('outcome', OUTCOME_MAX) };
  const open = s.items.length === 0 ? TOOL_TEXT.stickyEmpty : TOOL_TEXT.stickyOpen(s.items.map((item) => stickyIdText(item.id)));
  const id = call.id;
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1) return { deny: TOOL_TEXT.answerBadId(open) };
  const item = s.items.find((each) => each.id === id);
  // `id < s.next`: a number this sticky has handed out; after /clear an old cleared id may not have been yet.
  if (item === undefined && id < s.next && call.cleared?.includes(id)) return { deny: TOOL_TEXT.answerCleared(stickyIdText(id)) };
  if (item === undefined) return { deny: TOOL_TEXT.answerUnknown(stickyIdText(id), open) };
  if (call.verdict !== undefined && !(VERDICTS as readonly unknown[]).includes(call.verdict)) return { deny: TOOL_TEXT.answerBadVerdict };
  if (item.ruling !== undefined && call.verdict === undefined) return { deny: TOOL_TEXT.answerVerdictOwed(stickyIdText(id)) };
  const next = { ...s, items: s.items.filter((item) => item.id !== id) };
  const left = next.items.length === 0 ? TOOL_TEXT.stickyEmpty : stickyCountText(next.items.length);
  return { text: TOOL_TEXT.answerTook(stickyIdText(id), left), next };
}

/** What the model is told of its sticky after a compaction: the open items, so it still knows what it pinned; none when empty. `meanwhile` words an item's ruling. */
export function stickyLines(s: GodSpeedSticky, meanwhile: (item: GodSpeedStickyItem) => string | undefined = (item) => item.ruling): string[] {
  if (s.items.length === 0) return [];
  const items = s.items.map((item) => `- ${stickyHeading(item)}: ${item.text}${meanwhile(item) === undefined ? '' : ` (meanwhile: ${meanwhile(item)})`}`);
  return [[`Still on the sticky, waiting on the user; take each off with ${ANSWER_TOOL} once the user answers it:`, ...items].join('\n')];
}
