// The three tools' calls as the transcript draws them, in place of raw arguments: a decision as its title and what the
// person got, god speed's end as a receipt of every decision of the run, an answer as what the person chose. The
// expanded view (ctrl+o, --verbose, an export) and the stored result, the one the model reads, keep every character.

import { cells } from './band';
import { block, button, clip, closedRow, column, keepAll, KIND_TONE, openCard, row, text, type CardNode } from './card';
import { rulingIdText, rulingOfItem, type Ruling, type RulingKind, type RulingReversal, type RulingsLog } from './rulings';
import { field, needText, toReviewText, type GodSpeedSticky } from './sticky';
import { ANSWER_TOOL, KINDS, OFF_TOOL, REVERSALS, RULING_TOOL } from './tools';

/** The props of a tool call's row that decide its drawing (`ui.render`'s ToolUse and ToolResult; a ToolResult has no `input`). */
export type CallProps = { tool_use_id: string; tool: string; input?: unknown; output?: unknown; isRunning?: boolean; isErrored: boolean; isInterrupted?: boolean; isExpanded?: boolean };
export type CallView = { columns: number; now: number; opened: ReadonlySet<string> };

const HEAD = '● ';
const GUTTER = '  ⎿  ';
const INDENT = '     ';
const LISTED = 'mcp__god-speed__';
/** The widest a row's block is drawn: past it a line is long to read. */
const BLOCK_MAX = 100;
const END_WORDS: Record<string, { text: string; tone: string }> = {
  resolved: { text: 'resolved', tone: 'success' }, blocked: { text: 'blocked', tone: 'error' }, lifted: { text: 'lifted on your word', tone: 'warning' }, 'not-an-order': { text: 'no order given', tone: 'warning' },
};

/** The text a call resolved to: the tool's own string, or the text blocks it came as. */
export function outputText(output: unknown): string | undefined {
  if (typeof output === 'string') return output;
  const blocks = Array.isArray(output) ? output : typeof output === 'object' && output !== null ? (output as { content?: unknown }).content : undefined;
  if (typeof blocks === 'string') return blocks;
  if (!Array.isArray(blocks)) return undefined;
  const parts = blocks.map((b: unknown) => (typeof b === 'object' && b !== null ? (b as { text?: unknown }).text : undefined)).filter((t): t is string => typeof t === 'string');
  return parts.length === 0 ? undefined : parts.join('\n');
}

const isDrawn = (p: CallProps): boolean => p.tool.startsWith(LISTED) && p.isExpanded !== true && p.isInterrupted !== true;
const inputOf = (p: CallProps): Record<string, unknown> => (typeof p.input === 'object' && p.input !== null ? (p.input as Record<string, unknown>) : {});
const body = (children: CardNode[]): CardNode => row([text(GUTTER, { dimColor: true }), column(children)]);
const head = (tone: CardNode['props'], children: CardNode[]): CardNode => row([text(HEAD, tone), ...children]);

/** The ruling a call logged: the log's own by the number the result names, else what the arguments say. */
function rulingOfCall(input: Record<string, unknown>, output: string | undefined, log: RulingsLog): { r: Ruling; isHeld: boolean } {
  const id = Number(/^Logged R(\d+)\b/.exec(output ?? '')?.[1] ?? 0), name = field(input.name);
  const held = log.rulings.find((r) => r.id === id && r.name === name);
  if (held !== undefined) return { r: held, isHeld: true };
  const kind = KINDS.find((k) => k === field(input.kind)), reversal = REVERSALS.find((v) => v === field(input.reversal)) ?? 'step';
  return { r: { id, at: '', name, ...(kind === undefined ? {} : { kind: kind as RulingKind }), asked: field(input.asked), did: field(input.did), undo: field(input.undo), reversal: reversal as RulingReversal, state: 'live' }, isHeld: false };
}

function rulingRow(p: CallProps, output: string | undefined, log: RulingsLog, sticky: GodSpeedSticky, view: CallView, width: number): CardNode {
  const input = inputOf(p), found = rulingOfCall(input, output, log), { isHeld } = found;
  // What the user cleared never reads as waiting again; a pin whose ruling was not logged is known by its item.
  const item = Number(/^(?:Logged R\d+ and pinned it as|Pinned) S(\d+)/.exec(output ?? '')?.[1] ?? 0);
  const cleared = log.reset?.rulings.find((x) => x.id === found.r.id && x.name === found.r.name);
  const isCleared = !isHeld && (cleared !== undefined || (log.reset?.items.includes(item) ?? false));
  const r = cleared ?? found.r;
  const question = field(input.question), key = `call:${p.tool_use_id}`;
  const waits = !isCleared && question !== '' && (!isHeld || (r.state === 'live' && sticky.items.some((item) => item.id === r.sticky)));
  const lead = isCleared ? 'You cleared' : r.state === 'kept' ? 'You kept' : r.state === 'flipped' ? 'You undid' : waits ? 'Needs you' : 'Decided for you';
  const tone: CardNode['props'] = r.kind === undefined ? { dimColor: true } : { color: KIND_TONE[r.kind] }, leadTone: CardNode['props'] = waits ? { color: 'warning', bold: true } : { dimColor: true };
  if (view.opened.has(key)) return column([head(tone, [text(lead, leadTone)]), row([text(INDENT), openCard(r, { columns: width, now: view.now, site: key, foldKey: key, canAnswer: isHeld, ...(waits ? { question } : {}) })])]);
  return column([head(tone, [button(key, { do: 'fold', key }, [text(`${lead} · `, leadTone), text(clip(r.name, Math.max(8, width - cells(lead) - 3)), { bold: true })])]), body([...(waits ? [block(question, width, { color: 'warning' })] : []), block(r.did, width, { dimColor: true })])]);
}

/** The rulings and pinned questions an end's result lists, by its own lines. */
function endListed(output: string): { ids: number[]; pins: { id: number; text: string }[] } {
  const lines = output.split('\n');
  return { ids: lines.flatMap((l) => { const m = /^- R(\d+) /.exec(l); return m === null ? [] : [Number(m[1])]; }), pins: lines.flatMap((l) => { const m = /^- S(\d+) · \w+: (.+)$/.exec(l); return m === null ? [] : [{ id: Number(m[1]), text: m[2]! }]; }) };
}

/** The end of god speed as a receipt: its reason, then every decision of the run: those with a waiting question, those to review, the settled. */
function offRow(p: CallProps, output: string | undefined, log: RulingsLog, sticky: GodSpeedSticky, view: CallView, width: number): CardNode {
  const input = inputOf(p), end = END_WORDS[field(input.status)] ?? { text: 'ended', tone: 'warning' };
  const all = endListed(output ?? ''), site = `call:${p.tool_use_id}`;
  const ids = all.ids.filter((id) => !log.reset?.rulings.some((r) => r.id === id));
  const pins = all.pins.filter((pin) => !log.reset?.items.includes(pin.id) || sticky.items.some((item) => item.id === pin.id)).map((pin) => pin.text);
  const listed = ids.map((id) => log.rulings.find((r) => r.id === id)).filter((r): r is Ruling => r !== undefined);
  const questions = new Map(sticky.items.flatMap((item) => { const r = rulingOfItem(log, item); return r === undefined ? [] : [[r.id, item.text] as const]; }));
  const waiting = listed.filter((r) => questions.has(r.id)), live = listed.filter((r) => r.state === 'live' && !questions.has(r.id));
  const settled = listed.filter((r) => r.state !== 'live'), lost = ids.length - listed.length;
  const count = [
    ...(ids.length === 0 ? [] : [`${ids.length} decision${ids.length === 1 ? '' : 's'} taken for you`]),
    ...(waiting.length === 0 ? [] : [needText(waiting.length)]),
    ...(live.length === 0 || live.length === ids.length ? [] : [toReviewText(live.length)]),
  ].join(' · ');
  return column([
    head({ color: end.tone }, [text('God speed ended · ', { dimColor: true }), text(end.text, { bold: true, color: end.tone })]),
    body([
      block(field(input.reason), width),
      ...(count === '' ? [] : [text(count, { bold: true })]),
      ...[...waiting, ...live, ...settled].map((r) => {
        const key = `${site}:${rulingIdText(r.id)}`, question = questions.get(r.id);
        if (view.opened.has(key)) return openCard(r, { columns: width, now: view.now, site, foldKey: key, canAnswer: true, ...(question === undefined ? {} : { question }) });
        return closedRow(r, { columns: width, peek: false, foldKey: key, isWaiting: question !== undefined });
      }),
      ...(lost === 0 ? [] : [text(`${lost} more in the full view (ctrl+o)`, { dimColor: true })]),
      ...pins.map((pin) => block(`still open: ${pin}`, width, { color: 'warning' })),
      ...(live.length > 1 ? [keepAll(site, live.map((r) => r.id))] : []),
    ]),
  ]);
}

function answerRow(p: CallProps, output: string | undefined, log: RulingsLog, width: number): CardNode {
  const input = inputOf(p), said = /\bR(\d+) (kept|flipped)/.exec(output ?? '');
  const r = said === null ? undefined : log.rulings.find((x) => x.id === Number(said[1])), verdict = said?.[2] ?? field(input.verdict);
  const lead = verdict === 'kept' ? 'You kept' : verdict === 'flipped' ? 'You undid' : 'Settled';
  return column([
    head({ color: verdict === 'flipped' ? 'warning' : 'success' }, [text(r === undefined ? lead : `${lead} · `, { dimColor: true }), ...(r === undefined ? [] : [text(clip(r.name, Math.max(8, width - 12)), { bold: true })])]),
    body([block(field(input.outcome), width, { dimColor: true })]),
  ]);
}

const REFUSED: Record<string, string> = { [RULING_TOOL]: 'Decision not logged', [OFF_TOOL]: 'God speed not ended', [ANSWER_TOOL]: 'Answer not taken' };

/** A call's row, or undefined for the engine's own: another tool, the expanded view, an interrupted call. */
export function callRow(p: CallProps, log: RulingsLog, sticky: GodSpeedSticky, view: CallView): CardNode | undefined {
  if (!isDrawn(p)) return undefined;
  const name = p.tool.slice(LISTED.length), output = outputText(p.output), width = Math.min(BLOCK_MAX, Math.max(20, view.columns - INDENT.length - 1));
  if (REFUSED[name] === undefined) return undefined;
  if (p.isErrored) return output === undefined ? undefined : column([head({ dimColor: true }, [text(REFUSED[name]!, { dimColor: true })]), body([block(output, width, { dimColor: true })])]);
  if (name === RULING_TOOL) return rulingRow(p, output, log, sticky, view, width);
  if (name === OFF_TOOL) return offRow(p, output, log, sticky, view, width);
  return answerRow(p, output, log, width);
}

/** Whether the result block under a row draws nothing: `callRow` drew it whole. */
export function isResultDrawn(p: CallProps): boolean {
  return isDrawn(p) && REFUSED[p.tool.slice(LISTED.length)] !== undefined && outputText(p.output) !== undefined;
}
