import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, Timer } from 'claude-code';
import { autoUpdateStart, type AutoUpdateIo } from '../src/auto-update';
import { bandLayout, CAP, LIFT_LABEL, NEEDS_DOT, type NeedsPlace } from '../src/band';
import { boardCallNamed, boardFilePath, BOARD_MAX_BYTES, BOARD_UNDRAWN, boardOversized, boardPaneAllowed, boardReminder, boardText, boardUnreadable, boardWriteRefused, type Board, type BoardPace } from '../src/board';
import { inkOn } from '../src/color';
import { COMMAND_SPEC, commandHolder } from '../src/command';
import { askRefusal, lawBody, lawLookNeeded, lawNeedle, lineOwed, messagesHoldText, owedLines, promptContext, promptSwitch, skillNamesGodSpeed, skillRefusal } from '../src/context';
import { linesLogged, NEEDS_TITLE, needsCall, needsUnread, needToast, type Need } from '../src/needs';
import { DEFAULT_STATE_FILE, resolveOptions, type Options } from '../src/options';
import { skillListingWithout } from '../src/skill-listing';
import { levelRow, onScreen, pluginLogDir, PluginLogQueue, type FlushResult, type PluginLogIo, type PluginLogLevel } from '../src/plugin-log';
import { stateFileLine, stateFileParse, stateFilePath, type StateLine } from '../src/state-file';
import { commandRun, commandVerb, OFF, statusEntry, switchCompacted, switchOff, switchOn, switchPaneClosed, switchRead, switchRecovered, toastText, toolLift, type BoardAt, type GodSpeed } from '../src/switch';
import { NEED_TOOL, OFF_TOOL, TOOL_TEXT, TOOLS } from '../src/tools';
import { VERSION } from '../src/version';
import { queueFate } from '../src/withdrawn';

// Thin adapter: every decision lives in src/. The switch is one $.state value kept with the transcript, so a resume
// and a compaction bring it back (a start reads a newer change from the state file) and a new session or /clear starts off. Only the user's typed prompt, the user's
// /god-speed and the user's press on the band turn it on; the model's god_speed_off turns it off, with the outcome the band shows.
// The tools (src/tools.ts) are offered to the main chat from its first request whatever the switch says, so the offer
// never changes mid-chat; a call the switch does not allow is refused at run. god_speed_need (src/needs.ts) works on
// or off: its list is kept in the switch, drawn first in the pane, and counted in the band.
// The board (src/board.ts) is a file the model writes with its own file tools and this module only reads: looked at
// after every tool result of any loop, at each start and turn end, and whenever Claude Code's file watcher sees it
// change, so the pane redraws whoever wrote it. The main chat's Read, Write and Edit of that one path ask nobody.
// Every event of the switch, the board and the pane is a row of the plugin log, a refusal too.

const OFF_LISTED = `mcp__god-speed__${OFF_TOOL}` as const;
const NEED_LISTED = `mcp__god-speed__${NEED_TOOL}` as const;
const PANE = 'board';
const PANE_TITLE = 'Board';
const COMMAND = COMMAND_SPEC.name;
/** The sweep's frame interval while a turn runs under god speed, and the band's refresh otherwise (its minutes). */
const FAST_MS = 150;
const SLOW_MS = 30_000;
const SWITCH = atom({ plugin: 'god-speed', key: 'switch' } as const, OFF);
const FRAME = atom({ plugin: 'god-speed', key: 'frame' } as const, 0);

type Log = { queue: PluginLogQueue; session?: string };
/** The board as last looked at: the file at `path`, its version (0 absent, undefined unknown) and when it last changed. */
type BoardSeen = { path: string; version: number | undefined; changedAt: number | null; board: Board };
type State = {
  options: Options;
  law?: string;
  isWorking: boolean;
  isOn: boolean;
  timer?: Timer;
  timerMs?: number;
  /** The session whose state file holds the current line. */
  fileSession?: string;
  logWork: Promise<void>;
  log?: Log;
  logFailed: boolean;
  /** Another owner holds `/god-speed` (src/command.ts); this plugin still answers it. */
  isHeld: boolean;
  /** A registration refused because no session was bound yet: tried again at the next typed prompt. */
  isUnbound: boolean;
  /** A user prompt typed over a running turn, its effect on the switch waiting for the transcript to say it was delivered. */
  held?: { text: string; at: number };
  /** Where the board is, for the session and state file `key` names. */
  boardAt?: { key: string; path: string };
  seen?: BoardSeen;
  /** Where Claude Code last drew the pane: `dock` is beside the chat. */
  seat?: string;
  /** Looks at the board, one at a time. */
  boardWork: Promise<void>;
  /** The board's pace (`BoardPace`): the last reminder, the main chat's results and the reminders no change answered. */
  remindedAt: number | null;
  steps: number;
  sinceChange: number;
  unanswered: number;
  /** When the main chat's current turn began. */
  turnAt: number | null;
  /** The warnings already said that would repeat (`faultOnce`), by their text. */
  faultsSaid: Set<string>;
};

const TRANSCRIPT_TAIL = 1 << 21;
/** Past this a queued prompt with no queue record counts as delivered: the switch must not stay unmoved on a transcript that stays silent. */
const HELD_GRACE_MS = 120000;

/** The held prompt's effect on the switch, applied once the transcript shows it delivered, dropped when it shows it pulled back. */
async function heldSettle(st: State, $: EngineInterface): Promise<void> {
  const held = st.held;
  if (held === undefined) return;
  try {
    let fate: ReturnType<typeof queueFate> = 'delivered';
    try {
      const { transcriptPath } = await $.session.info();
      const { size } = await $.fs.stat(transcriptPath);
      const offset = Math.max(0, size - TRANSCRIPT_TAIL);
      fate = queueFate(await $.fs.read(transcriptPath, { offset, length: size - offset }), held.text, held.at);
    } catch (error) {
      fault(st, $, 'warning', 'queue-unread', 'prompt.submit', error, `god-speed: reading the transcript for a withdrawn prompt failed, the prompt counts as delivered: ${message(error)}`);
    }
    if (fate === 'pending' && (await $.clock.now()) - held.at < HELD_GRACE_MS) return;
    delete st.held;
    if (fate !== 'withdrawn') await change(st, $, (s) => ({ next: promptSwitch(s, { text: held.text, isUser: true, now: held.at }, st.options.patterns) }));
    plog(st, $, 'info', fate === 'withdrawn' ? 'prompt-withdrawn' : 'prompt-settled', `a prompt typed over a running turn was ${fate === 'withdrawn' ? 'pulled back' : 'taken in'}`, 'heldSettle', { fate });
  } catch (error) {
    delete st.held;
    fault(st, $, 'error', 'prompt-failed', 'prompt.submit', error, `god-speed: settling a queued prompt failed, god speed is unchanged: ${message(error)}`);
  }
}

/** What went wrong in words: a thrown error's, or the plain failure a `.catch` handler reads on `next.error`. */
function message(error: unknown): string {
  if (error instanceof Error) return error.message;
  const failure = typeof error === 'object' && error !== null ? (error as { kind?: unknown; message?: unknown }) : {};
  return String(failure.message ?? failure.kind ?? error);
}

// ---- logging: the family's plugin log (src/plugin-log.ts), off the hook's path --------------------------------------

function pluginLogScreen($: EngineInterface, line: string): void {
  try { $.ui.log(line); }
  catch { /* The screen itself is unavailable; do not fail hook work. */ }
}

function pluginLogIo($: EngineInterface): PluginLogIo {
  return {
    run: async (argv, cwd) => {
      try { return await $.process.run(argv, cwd === undefined ? { timeoutMs: 15_000 } : { cwd, timeoutMs: 15_000 }); }
      catch (error) { throw new Error(`$.process.run failed: ${message(error)}`); }
    },
    read: (path) => $.fs.read(path),
    stat: (path) => $.fs.stat(path),
  };
}

async function flushQueue($: EngineInterface, queue: PluginLogQueue): Promise<FlushResult> {
  const result = await queue.flush(pluginLogIo($));
  if (result.screen !== undefined) pluginLogScreen($, result.screen);
  return result;
}

async function queuePluginLog(st: State, $: EngineInterface, level: PluginLogLevel, event: string, msg: string, where: string, detail?: Record<string, unknown>): Promise<void> {
  if (st.log === undefined) {
    const root = await $.env.get('PLUGIN_LOG_DIR');
    const home = await $.env.get('HOME');
    let session: string | undefined;
    try { session = await $.session.id(); }
    catch (error) { $.ui.log(`god-speed: plugin log session id unreadable: ${message(error)}`, { to: 'debug' }); }
    st.log = { queue: new PluginLogQueue(pluginLogDir(root, home, 'god-speed'), 'god-speed', VERSION), ...(session === undefined ? {} : { session }) };
  }
  const log = st.log;
  log.queue.add(levelRow({ plugin: 'god-speed', version: VERSION, level, event, msg, where: `hooks/god-speed.tsx#${where}`, ...(log.session === undefined ? {} : { session: log.session }), ...(detail === undefined ? {} : { detail }) }, await $.clock.now()));
  st.logFailed = false;
  void flushQueue($, log.queue);
}

function plog(st: State, $: EngineInterface, level: PluginLogLevel, event: string, msg: string, where: string, detail?: Record<string, unknown>): void {
  st.logWork = st.logWork.then(() => queuePluginLog(st, $, level, event, msg, where, detail)).catch((error: unknown) => {
    if (!st.logFailed) pluginLogScreen($, `god-speed: plugin log initialization/row failed: ${message(error)}`);
    st.logFailed = true;
  });
}

/** A failure: its row, and its line on screen for an error row only. */
function fault(st: State, $: EngineInterface, level: PluginLogLevel, event: string, where: string, error: unknown, text: string): void {
  plog(st, $, level, event, text, where, { error: message(error) });
  try { $.ui.log(text, onScreen(level) ? undefined : { to: 'debug' }); }
  catch { /* The screen itself is unavailable. */ }
}

// ---- the switch's surroundings: options, law, status, state file, toast, ticker ---------------------------------------

async function loadOptions(st: State, $: EngineInterface, config: Readonly<Record<string, unknown>>): Promise<void> {
  st.options = resolveOptions(config, {
    GOD_SPEED_PHRASES: await $.env.get('GOD_SPEED_PHRASES'),
    GOD_SPEED_BAND: await $.env.get('GOD_SPEED_BAND'),
    GOD_SPEED_COLOR: await $.env.get('GOD_SPEED_COLOR'),
    GOD_SPEED_MOTION: await $.env.get('GOD_SPEED_MOTION'),
    GOD_SPEED_STATUS_LINE: await $.env.get('GOD_SPEED_STATUS_LINE'),
    GOD_SPEED_STATE_FILE: await $.env.get('GOD_SPEED_STATE_FILE'),
  });
  if (st.options.errors.length > 0) {
    plog(st, $, 'warning', 'bad-options', st.options.errors.join('; '), 'loadOptions');
    $.ui.log(`god-speed: ${st.options.errors.join('; ')}; the default applies`);
  }
}

/** The law's body from the plugin's own law file; read once per load. */
async function lawText(st: State, $: EngineInterface): Promise<string> {
  if (st.law === undefined) st.law = lawBody(await $.fs.read(`${$.plugin.root}/law/SKILL.md`));
  return st.law;
}

/**
 * Whether the law is in the model's context, by reading the messages the next request is built from; asked only when a
 * line is owed and `hasLaw` is unknown. A failed look is never "present": the law is sent.
 */
async function lawInContext(st: State, $: EngineInterface, law: string, where: string): Promise<boolean> {
  try {
    const needle = lawNeedle(law);
    if (needle === '') throw new Error('the law has no line over 80 characters to look for');
    const messages: unknown = await $.session.messages({ as: 'api' });
    if (!Array.isArray(messages)) throw new Error(`the read was refused: ${String((messages as { deny?: unknown } | null)?.deny)}`);
    return messagesHoldText(messages, needle);
  } catch (error) {
    fault(st, $, 'warning', 'law-look-failed', where, error, `god-speed: reading the context for the law failed, so the law is sent: ${message(error)}`);
    return false;
  }
}

async function writeStateFile(st: State, $: EngineInterface, s: GodSpeed, kept?: GodSpeed): Promise<void> {
  if (st.options.stateFile === '') return;
  try {
    const id = await $.session.id();
    await $.fs.write(stateFilePath(st.options.stateFile, id, await $.env.get('HOME')), stateFileLine(s, kept));
    st.fileSession = id;
  } catch (error) {
    fault(st, $, 'warning', 'state-file-failed', 'writeStateFile', error, `god-speed: writing the state file failed: ${message(error)}`);
  }
}

/** The ticker: fast while a turn runs under god speed with motion on, slow otherwise; each tick moves the band's frame. */
function tickerSync(st: State, $: EngineInterface): void {
  const ms = st.isOn && st.isWorking && st.options.motion ? FAST_MS : SLOW_MS;
  if (st.timer !== undefined && st.timerMs === ms) return;
  st.timer?.cancel();
  st.timerMs = ms;
  st.timer = $.clock.every(ms, () => {
    update($, FRAME, (f) => (f + 1) % 1_000_000).catch((error: unknown) => fault(st, $, 'debug', 'frame-failed', 'tickerSync', error, `god-speed: moving the band failed: ${message(error)}`));
  });
}

/** Everything a state change shows: the status entry, the state file, the ticker and, on a change of on/off, a toast. */
async function publish(st: State, $: EngineInterface, before: GodSpeed, after: GodSpeed): Promise<void> {
  st.isOn = after.isOn;
  if (st.options.statusLine) $.ui.status(statusEntry(after));
  tickerSync(st, $);
  if (before.isOn === after.isOn) return;
  st.steps = st.sinceChange = st.unanswered = 0;
  $.ui.toast(toastText(after));
  plog(st, $, 'info', after.isOn ? 'on' : 'off', toastText(after), 'publish', { by: after.by, status: after.status, reason: after.reason });
  await writeStateFile(st, $, after);
}

/**
 * Applies one transition to the stored switch, read and written at one version (tried again when another write came
 * between), and publishes it; resolves the transition's own answer. The host keeps only a value its module writes with
 * a literal `$.state.set({ plugin, key }, value, { lasts: 'transcript' })`.
 */
async function change<T extends { next: GodSpeed }>(st: State, $: EngineInterface, step: (s: GodSpeed) => T): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const stored = await $.state.get({ plugin: 'god-speed', key: 'switch' });
    const before = switchRead(stored.value);
    const out = step(before);
    if (out.next === before) return out;
    const written = await $.state.set({ plugin: 'god-speed', key: 'switch' }, out.next, { ifVersion: stored.version, lasts: 'transcript' });
    if (written.isSet) {
      await publish(st, $, before, out.next);
      return out;
    }
    if (attempt >= 4) throw new Error('the switch kept changing under five writes in a row');
  }
}

/**
 * Claude Code saves the switch (`lasts: 'transcript'`) only when a turn ends, so a process killed in mid-turn resumes
 * with the one before; the state file was written at the change. Read at a start (before the file is written) and at a
 * resume inside the process. Never throws; false when the file holds a change that could not be stored, so it must stay.
 */
async function recover(st: State, $: EngineInterface): Promise<boolean> {
  if (st.options.stateFile === '') return true;
  let line: StateLine | undefined;
  try {
    const path = stateFilePath(st.options.stateFile, await $.session.id(), await $.env.get('HOME'));
    if (!(await $.fs.exists(path))) return true;
    const found = stateFileParse(await $.fs.read(path));
    line = found;
    const out = await change(st, $, (s) => ({ next: switchRecovered(s, found), before: s }));
    if (out.next === out.before) return true;
    const iso = (at: number | null): string | null => (at === null ? null : new Date(at).toISOString());
    plog(st, $, 'info', 'state-recovered', 'god speed read back from the state file: its change is newer than the restored switch', 'recover', { restored: iso(out.before.since), file: iso(out.next.since), isOn: out.next.isOn });
    return true;
  } catch (error) {
    fault(st, $, 'warning', 'state-file-unread', 'recover', error, `god-speed: reading the state file back failed, the restored switch stands: ${message(error)}`);
    return line === undefined;
  }
}

/** The session's board, absolute; read once per session and state file. */
async function boardPath(st: State, $: EngineInterface): Promise<string> {
  const session = await $.session.id(), stateFile = st.options.stateFile, key = `${session}\n${stateFile}`;
  if (st.boardAt?.key === key) return st.boardAt.path;
  const path = boardFilePath(stateFile, DEFAULT_STATE_FILE, session, await $.env.get('HOME'), await $.session.root());
  st.boardAt = { key, path };
  return path;
}

/** What stands at the board's path; `known` itself while the file has not changed since. A failed look is a line the pane shows, never an absent board. */
async function boardRead($: EngineInterface, path: string, known: BoardSeen | undefined): Promise<BoardSeen> {
  let version: number | undefined, changedAt: number | null = null;
  try {
    if (!(await $.fs.exists(path))) return known?.board.kind === 'absent' && known.version === 0 ? known : { path, version: 0, changedAt, board: { kind: 'absent' } };
    const stat = await $.fs.stat(path);
    version = stat.version;
    changedAt = stat.mtimeMs;
    if (known !== undefined && version !== undefined && known.version === version && !(known.board.kind === 'fault' && known.board.event === 'board-unreadable')) return known;
    if (stat.kind !== 'file') return { path, version, changedAt, board: boardUnreadable(path, 'it is not a file') };
    if (stat.size > BOARD_MAX_BYTES) return { path, version, changedAt, board: boardOversized(path, stat.size) };
    return { path, version, changedAt, board: boardText(await $.fs.read(path)) };
  } catch (error) {
    return { path, version, changedAt, board: boardUnreadable(path, message(error)) };
  }
}

const boardDrawn = (board: Board): string => (board.kind === 'absent' ? '' : board.kind === 'text' ? board.text : board.line);

/** Looks at the board, after any look already running: a change redraws the pane and may open it. `isStart` fits the pane to the session though nothing changed. Never throws. */
function boardLook(st: State, $: EngineInterface, where: string, isStart = false): Promise<void> {
  st.boardWork = st.boardWork.then(() => boardLookNow(st, $, where, isStart)).catch((error: unknown) => faultOnce(st, $, 'board-look-failed', where, error, `god-speed: looking at the board failed, the pane may show an old one: ${message(error)}`));
  return st.boardWork;
}

async function boardLookNow(st: State, $: EngineInterface, where: string, isStart: boolean): Promise<void> {
  const path = await boardPath(st, $);
  const known = st.seen?.path === path ? st.seen : undefined;
  // Another session's board: the pace counted so far was the other run's.
  if (st.seen !== undefined && known === undefined) { st.remindedAt = null; st.steps = st.sinceChange = st.unanswered = 0; }
  const seen = await boardRead($, path, known);
  st.seen = seen;
  if (seen === known && !isStart) return;
  const isChange = known !== undefined && seen !== known && (seen.version !== known.version || boardDrawn(seen.board) !== boardDrawn(known.board));
  if (isChange || (known === undefined && seen.board.kind !== 'absent')) {
    if (seen.board.kind === 'fault') plog(st, $, 'warning', seen.board.event, `god-speed: ${seen.board.line}`, where, { path });
    redraw(st, $, where);
  }
  if (isChange) {
    st.steps = st.sinceChange = st.unanswered = 0;
    if (seen.board.kind !== 'fault') plog(st, $, 'info', 'board-changed', seen.board.kind === 'absent' ? 'the board is empty or gone' : 'the board was rewritten', where, { chars: boardDrawn(seen.board).length });
  }
  await paneSync(st, $, where, isChange);
}

/** `paneSync` after any look already running: one that read the switch before a need was saved must not close its pane. */
function paneSyncQueued(st: State, $: EngineInterface, where: string, isNewNeed: boolean): Promise<void> {
  st.boardWork = st.boardWork.then(() => paneSync(st, $, where, false, isNewNeed));
  return st.boardWork;
}

/** The pane is up while a need is open or the board has content: opened unasked, over the user's own close only for a new need (`isNewNeed`) or a later run's board, and closed where nothing is left to show. Never throws. */
async function paneSync(st: State, $: EngineInterface, where: string, isChange: boolean, isNewNeed = false): Promise<void> {
  try {
    const s = switchRead(await read($, SWITCH)), isWanted = hasBoard(st) || s.needs.length > 0;
    const up = (await $.ui.panes()).find((pane) => pane.id === PANE);
    // A new need asks again for a pane that waits undrawn or behind another's tab.
    if (isWanted === (up !== undefined) && !(isNewNeed && up?.isShown === false)) return;
    if (!isWanted) await $.ui.close({ id: PANE });
    else {
      if (!boardPaneAllowed(s, isChange, isNewNeed)) return;
      // Unasked, Claude Code draws no pane on a narrow terminal, and the user would see nothing at all.
      if (!(await paneShow(st, $)) && isChange) $.ui.toast(BOARD_UNDRAWN);
    }
    // The band says whether the pane holds the needs.
    if (s.needs.length > 0) redraw(st, $, where);
    plog(st, $, 'info', isWanted ? 'pane-opened' : 'pane-closed', `the board's pane ${isWanted ? 'opened' : 'closed'}`, where);
  } catch (error) {
    fault(st, $, 'warning', 'board-pane-failed', where, error, `god-speed: opening or closing the board's pane failed: ${message(error)}`);
  }
}

/** Opens the pane, whatever closed it before: a close of the user's is over. Resolves whether the terminal draws it. */
async function paneShow(st: State, $: EngineInterface): Promise<boolean> {
  const { isPlaced } = await $.ui.open({ id: PANE, title: PANE_TITLE });
  await change(st, $, (s) => ({ next: switchPaneClosed(s, null) }));
  return isPlaced;
}

/** Asks for the pane's drawing again: the engine keeps the last one, and the board is no $.state value. */
function redraw(st: State, $: EngineInterface, where: string): void {
  try { $.ui.invalidate('ui.render'); }
  catch (error) { fault(st, $, 'warning', 'board-pane-stale', where, error, `god-speed: the pane may keep an old board: ${message(error)}`); }
}

/** Where the user finds the open needs now. */
async function needsPlace(st: State, $: EngineInterface): Promise<NeedsPlace> {
  try {
    if (!(await $.ui.panes()).some((pane) => pane.id === PANE && pane.isPlaced && pane.isShown)) return 'closed';
    return st.seat === 'dock' ? 'right' : 'panel';
  } catch (error) {
    faultOnce(st, $, 'board-pane-failed', 'ui.render', error, `god-speed: asking whether the pane is up failed, the band names the way in: ${message(error)}`);
    return 'closed';
  }
}

/** `/god-speed board`: the pane, opened whatever closed it. */
async function paneOpen(st: State, $: EngineInterface): Promise<string> {
  await boardLook(st, $, 'command.run');
  const hasNeeds = switchRead(await read($, SWITCH)).needs.length > 0;
  if (st.seen === undefined && !hasNeeds) return 'The board could not be looked at; the plugin log says why.';
  if (!hasBoard(st) && !hasNeeds) return 'No board in this chat yet: the model writes one while god speed is on.';
  try {
    await paneShow(st, $);
    redraw(st, $, 'command.run');
    plog(st, $, 'info', 'pane-opened', "the user opened the board's pane", 'command.run');
  } catch (error) {
    fault(st, $, 'warning', 'board-pane-failed', 'command.run', error, `god-speed: opening the board's pane failed: ${message(error)}`);
    return hasBoard(st) ? `The pane did not open; the board is ${st.seen!.path}` : 'The pane did not open; the plugin log says why.';
  }
  return hasBoard(st) ? `The board is in the panel: ${st.seen!.path}` : 'What needs you is in the panel.';
}

/** Whether the board's own name is a link, which would lead a write elsewhere; a name nothing stands at is none. */
async function boardIsLink($: EngineInterface, path: string): Promise<boolean> {
  try { return (await $.fs.stat(path)).isLink; }
  catch { return $.fs.exists(path); }
}

/** One toast and one native notification for each need not shown before: the notification is the terminal's own signal. */
async function needsAnnounce(st: State, $: EngineInterface, fresh: readonly Need[]): Promise<void> {
  for (const need of fresh) {
    $.ui.toast(needToast(need));
    try {
      const sent = await $.ui.notify(need.need, { title: NEEDS_TITLE });
      if (!sent.isSent) plog(st, $, 'info', 'need-unnotified', 'no native notification was sent', 'needsAnnounce', { reason: sent.reason });
    } catch (error) {
      fault(st, $, 'warning', 'need-notify-failed', 'needsAnnounce', error, `god-speed: the notification of a need failed, the pane shows it all the same: ${message(error)}`);
    }
  }
}

/** A press on the band: only the person presses, so it may turn god speed on as well as off. */
async function bandPress(st: State, $: EngineInterface, to: 'on' | 'off'): Promise<void> {
  try {
    const now = await $.clock.now();
    await change(st, $, (s) => ({ next: to === 'on' ? switchOn(s, 'band', now) : switchOff(s, 'band', now) }));
  } catch (error) {
    fault(st, $, 'error', 'band-press-failed', 'bandPress', error, `god-speed: the band press failed, god speed is unchanged: ${message(error)}`);
  }
}

/**
 * Registers `/god-speed`; never throws, so the start's later steps always run. A refusal while another owner holds the
 * name is an info row naming that owner's source; any other failure an error on screen.
 */
async function commandRegister(st: State, $: EngineInterface): Promise<void> {
  const wasHeld = st.isHeld;
  await commandRegisterTry(st, $);
  if (st.isHeld === wasHeld) return;
  // The menu caches each command's line from before the start: ask for /god-speed's again.
  try { $.ui.invalidate('command.describe'); }
  catch (error) { fault(st, $, 'warning', 'command-describe-stale', 'commandRegister', error, `god-speed: the menu may keep its old /god-speed line: ${message(error)}`); }
}

async function commandRegisterTry(st: State, $: EngineInterface): Promise<void> {
  st.isHeld = false;
  try {
    await $.command.register(COMMAND_SPEC);
    return;
  } catch (error) {
    if (isUnbound(error)) { st.isUnbound = true; return; }
    let holder;
    try {
      holder = commandHolder(await $.command.list(), $.plugin.name);
    } catch (listError) {
      fault(st, $, 'error', 'command-register-failed', 'commandRegisterTry', error, `god-speed: registering /god-speed failed, and the command list is unreadable (${message(listError)}): ${message(error)}`);
      return;
    }
    if (holder === undefined) {
      fault(st, $, 'error', 'command-register-failed', 'commandRegisterTry', error, `god-speed: registering /god-speed failed, it may not run: ${message(error)}`);
      return;
    }
    st.isHeld = true;
    plog(st, $, 'info', 'command-name-held', `god-speed: /god-speed is held by a ${holder.source} command; this plugin answers it in its place`, 'commandRegisterTry', { source: holder.source, ...(holder.plugin === undefined ? {} : { plugin: holder.plugin }) });
  }
}

/** Claude Code takes no `$.tool` or `$.command` call before its session is bound, nor once the chat is leaving. */
const isUnbound = (error: unknown): boolean => message(error).includes('no session is bound');

/** Registers the tools and /god-speed; where no session is bound, says so and leaves `st.isUnbound` for the next prompt. */
async function offer(st: State, $: EngineInterface): Promise<void> {
  st.isUnbound = false;
  try {
    for (const tool of TOOLS) await $.tool.register(tool);
    await commandRegister(st, $);
  } catch (error) {
    if (!isUnbound(error)) throw error;
    st.isUnbound = true;
  }
  if (st.isUnbound) plog(st, $, 'info', 'session-unbound', 'no session is bound yet (the chat is starting or leaving): the tools and /god-speed are registered at the next prompt', 'offer');
}

/** A tool call the plugin answered with a refusal: its row, and the refusal. */
function refused(st: State, $: EngineInterface, event: string, where: string, deny: string, detail: Record<string, unknown> = {}): { deny: string } {
  plog(st, $, 'info', event, deny, where, detail);
  return { deny };
}

/** A tool handler that broke: its error row, and the line the model reads. */
function toolFailed(st: State, $: EngineInterface, tool: string, error: unknown, deny: string): { deny: string } {
  fault(st, $, 'error', 'tool-failed', 'tool.run', error, `god-speed: ${tool} failed: ${message(error)}`);
  return { deny };
}

/** A warning a part would repeat many times a second or a call: logged once per cause. */
function faultOnce(st: State, $: EngineInterface, event: string, where: string, error: unknown, text: string): void {
  if (st.faultsSaid.has(text)) return;
  st.faultsSaid.add(text);
  fault(st, $, 'warning', event, where, error, text);
}

/** A drawing that broke: Claude Code's own, or one plain line, shows in its place. */
function drawFailed(st: State, $: EngineInterface, part: string, error: unknown): void {
  faultOnce(st, $, 'draw-failed', 'ui.render', error, `god-speed: drawing the ${part} failed: ${message(error)}`);
}

/** Whether the board last looked at has something to show. */
const hasBoard = (st: State): boolean => st.seen !== undefined && st.seen.board.kind !== 'absent';
async function boardAt(st: State, $: EngineInterface): Promise<BoardAt> { return { path: await boardPath(st, $), hasBoard: hasBoard(st) }; }

const isUserOrigin = (kind: string): boolean => kind === 'composer' || kind === 'bridge';

// The marketplace auto-update's engine, built here so no `$` crosses an import; $.env.get takes only a literal name.
function autoUpdateIo($: EngineInterface): AutoUpdateIo {
  return {
    env: { xdgStateHome: () => $.env.get('XDG_STATE_HOME'), home: () => $.env.get('HOME'), configDir: () => $.env.get('CLAUDE_CONFIG_DIR'), disableAutoupdater: () => $.env.get('DISABLE_AUTOUPDATER') },
    exists: (path) => $.fs.exists(path),
    read: (path) => $.fs.read(path),
    run: (argv, timeoutMs, stdin) => $.process.run(argv, stdin === undefined ? { timeoutMs } : { timeoutMs, stdin }),
  };
}

export const register: Register = (on, config) => {
  const st: State = { options: resolveOptions({}), isWorking: false, isOn: false, logWork: Promise.resolve(), logFailed: false, isHeld: false, isUnbound: false, faultsSaid: new Set(), boardWork: Promise.resolve(), remindedAt: null, steps: 0, sinceChange: 0, unanswered: 0, turnAt: null };

  on('session.start', async ($, e, next) => {
    autoUpdateStart(autoUpdateIo($), (level, event, msg, where, detail) => plog(st, $, level, event, msg, where, detail));
    try {
      await loadOptions(st, $, config);
      await offer(st, $);
      const isFileFree = await recover(st, $);
      await boardLook(st, $, 'session.start', true);
      const stored = await read($, SWITCH), s = switchRead(stored), unread = needsUnread(stored);
      if (unread > 0) plog(st, $, 'warning', 'needs-unread', `${unread} stored need(s) could not be read and are not shown`, 'session.start', { unread });
      st.isOn = s.isOn;
      if (st.options.statusLine) $.ui.status(statusEntry(s));
      if (isFileFree) await writeStateFile(st, $, s);
      else st.fileSession = await $.session.id();
      tickerSync(st, $);
      plog(st, $, 'info', 'started', `god-speed ${VERSION} started, god speed ${s.isOn ? 'on' : 'off'}`, 'session.start', { isOn: s.isOn, hasBoard: hasBoard(st), band: st.options.band, isHeld: st.isHeld });
    } catch (error) {
      fault(st, $, 'error', 'session-start-failed', 'session.start', error, `god-speed: starting failed, god speed may be unavailable: ${message(error)}`);
    }
    return next(e);
  });

  // The user's own typed prompt is the only prompt that can turn god speed on; a main-chat prompt carries the line owed.
  on('prompt.submit', async ($, e, next) => {
    // `/god-speed …` already decided at command.run; its line names the phrase and must not turn god speed on.
    if (e.command?.name === COMMAND) return next(e);
    try {
      // A typed prompt proves a bound session: what the start could not register is registered before the turn lists its tools.
      // A registration that fails here is its own fault: the prompt is still read.
      if (st.isUnbound) await offer(st, $).catch((error: unknown) => fault(st, $, 'error', 'registration-failed', 'prompt.submit', error, `god-speed: registering failed, god speed may be unavailable: ${message(error)}`));
      await heldSettle(st, $);
      const law = await lawText(st, $);
      const now = await $.clock.now();
      const isUser = isUserOrigin(e.origin.kind) && e.isMeta !== true;
      // Typed over a running turn (turnId set), the prompt may still be pulled back: its effect on the switch waits.
      const isQueued = isUser && e.turnId !== undefined;
      if (isQueued) {
        if (st.held !== undefined) await change(st, $, (s) => ({ next: promptSwitch(s, { text: st.held!.text, isUser: true, now: st.held!.at }, st.options.patterns) }));
        st.held = { text: e.text, at: now };
        plog(st, $, 'debug', 'prompt-held', 'a prompt typed over a running turn waits to be taken in', 'prompt.submit');
      }
      const prompt = { text: e.text, isUser: isUser && !isQueued, isTyped: isUser, now };
      const lawFound = lawLookNeeded(promptSwitch(switchRead(await read($, SWITCH)), prompt, st.options.patterns)) && await lawInContext(st, $, law, 'prompt.submit');
      await boardLook(st, $, 'prompt.submit');
      const board = await boardAt(st, $);
      const out = await change(st, $, (s) => promptContext(s, prompt, st.options.patterns, law, lawFound, board));
      if (st.options.stateFile !== '' && st.fileSession !== (await $.session.id())) await writeStateFile(st, $, out.next);
      const context = out.context;
      if (isUser && out.next.isOn) plog(st, $, 'debug', 'request', `request ${out.next.requests} under god speed`, 'prompt.submit', { requests: out.next.requests });
      if (context.length > 0) plog(st, $, 'info', 'model-told', `${context.length} line(s) added to a prompt`, 'prompt.submit', { lines: linesLogged(context), chars: context.join('\n').length });
      if (context.length > 0) return next({ ...e, context: [...(e.context ?? []), ...context] });
    } catch (error) {
      fault(st, $, 'error', 'prompt-failed', 'prompt.submit', error, `god-speed: reading the prompt failed, god speed is unchanged: ${message(error)}`);
    }
    return next(e);
  }).catch(($, e, next) => next(e));

  on('command.run', { command: COMMAND }, async ($, e) => {
    const now = await $.clock.now();
    const board = commandVerb(e.args) === 'board' ? await paneOpen(st, $) : '';
    const out = await change(st, $, (s) => commandRun(s, e.args, isUserOrigin(e.origin.kind), now, st.isHeld, board));
    plog(st, $, 'info', 'command', out.text, 'command.run', { args: e.args, origin: e.origin.kind });
    return { text: out.text, isTextDisplayOnly: true };
  }).catch(($, e, next) => {
    fault(st, $, 'error', 'command-failed', 'command.run', next.error, `god-speed: the command failed; god speed is unchanged: ${message(next.error)}`);
    return { text: 'god-speed: the command failed; god speed is unchanged.', isTextDisplayOnly: true };
  });

  // While another owner holds /god-speed, the menu shows this plugin's line, as the plugin answers the command.
  on('command.describe', { command: COMMAND }, ($, e, next) => (st.isHeld ? next({ ...e, description: COMMAND_SPEC.description, argumentHint: COMMAND_SPEC.argumentHint, isHidden: false }) : next(e)));

  // The standalone god-speed skill this plugin supersedes leaves every loop's skill list; every other byte stays.
  on('prompt.attachment', { type: 'skill_listing' }, async ($, e, next) => {
    const result = await next(e);
    if (result.text === null) return result;
    const text = skillListingWithout(result.text, COMMAND);
    return text === result.text ? result : { ...result, text };
  }).catch(($, e, next) => {
    plog(st, $, 'warning', 'skill-listing-failed', `god-speed: the skill list passed unchanged: ${message(next.error)}`, 'prompt.attachment', { agentId: e.agentId });
    return next(e);
  });

  // Both tools are offered to the main chat whatever the switch says, never to a sub-agent; tool.run refuses one that
  // calls either anyway. The answer reads nothing that changes, so the offer made at a loop's first request holds.
  on('tool.offer', { tool: /^mcp__god-speed__/ }, ($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)))
    .catch(($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)));

  on('tool.run', { tool: OFF_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const input = e as unknown as { status?: unknown; reason?: unknown };
    await boardLook(st, $, 'tool.run');
    const board = await boardAt(st, $);
    let answer: { deny: string } | { text: string } = { deny: TOOL_TEXT.noAnswer };
    await change(st, $, (s) => {
      const out = toolLift(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), status: input.status, reason: input.reason, now }, board);
      answer = out;
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return refused(st, $, 'off-refused', 'tool.run', settled.deny, { status: input.status, agentId: e.agentId });
    return { result: settled.text, content: [{ type: 'text', text: settled.text }] };
  }).catch(($, e, next) => toolFailed(st, $, OFF_TOOL, next.error, TOOL_TEXT.offFailed));

  on('tool.run', { tool: NEED_LISTED }, async ($, e) => {
    const input = e as unknown as { needs?: unknown };
    let answer: ReturnType<typeof needsCall> = { deny: TOOL_TEXT.noAnswer };
    await change(st, $, (s) => {
      const out = needsCall(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), needs: input.needs });
      answer = out;
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as ReturnType<typeof needsCall>;
    if ('deny' in settled) return refused(st, $, 'need-refused', 'tool.run', settled.deny, { agentId: e.agentId });
    plog(st, $, 'info', 'needs', `${settled.next.needs.length} need(s) shown`, 'tool.run', { shown: settled.next.needs.length, fresh: settled.fresh.length });
    // The open need shows whatever the notification does.
    await paneSyncQueued(st, $, 'tool.run', settled.fresh.length > 0);
    await needsAnnounce(st, $, settled.fresh);
    return { result: settled.text, content: [{ type: 'text', text: settled.text }] };
  }).catch(($, e, next) => toolFailed(st, $, NEED_TOOL, next.error, TOOL_TEXT.needFailed));

  // The main chat's file tools on the board, its own end of god speed and its list of needs ask nobody: the user is away. Only an ask of the
  // mode's own is answered; a rule or setting of the user's, another hook's ask, an organization's ceiling and every
  // refusal stand, and so does the ask where the board's name is a link.
  on('tool.check', { tool: /^(Read|Write|Edit|mcp__god-speed__god_speed_(off|need))$/ }, async ($, e, next) => {
    const verdict = await next(e);
    if (verdict.decision !== 'ask' || verdict.rule !== undefined || verdict.hook !== undefined || verdict.plugin !== undefined
      || verdict.setting !== undefined || (verdict.ceiling !== undefined && verdict.ceiling !== 'allow')) return verdict;
    if (e.tool === OFF_LISTED) return e.agentId === undefined ? { decision: 'allow', reason: 'it only ends god speed' } : verdict;
    if (e.tool === NEED_LISTED) return e.agentId === undefined ? { decision: 'allow', reason: 'it only shows the user what is needed from them' } : verdict;
    const path = await boardPath(st, $);
    if (!boardCallNamed(e, path)) return verdict;
    if (await boardIsLink($, path)) {
      plog(st, $, 'warning', 'board-linked', `god-speed: the board ${path} is a link, so a ${e.tool} of it asks as usual`, 'tool.check', { tool: e.tool });
      return verdict;
    }
    plog(st, $, 'debug', 'board-allowed', `a ${e.tool} of the board ran without asking`, 'tool.check', { tool: e.tool });
    return { decision: 'allow', reason: "the chat's own god-speed board" };
  }).catch(($, e, next) => {
    fault(st, $, 'warning', 'board-check-failed', 'tool.check', next.error, `god-speed: deciding on a ${e.tool} call failed, it asks as usual: ${message(next.error)}`);
    return next(e);
  });

  // A Skill call naming the law loads nothing: off, only the user turns it on; on, the law is already here.
  // Every other main-chat tool result carries a line owed mid-turn.
  // A main-chat AskUserQuestion under god speed is refused: the fork is the model's to decide.
  on('tool.call', async ($, e, next) => {
    if (e.tool === 'Skill' && skillNamesGodSpeed(e.skill)) return refused(st, $, 'skill-refused', 'tool.call', skillRefusal(switchRead(await read($, SWITCH))), { agentId: e.agentId });
    if (e.tool === 'AskUserQuestion') {
      const deny = askRefusal(switchRead(await read($, SWITCH)), e.agentId);
      if (deny !== null) return refused(st, $, 'question-refused', 'tool.call', deny, { questions: (e as { questions?: unknown }).questions });
    }
    const result = await next(e);
    // Any loop's tool may have written the board, a shell command too.
    await boardLook(st, $, 'tool.call');
    // A prompt typed over the turn is absorbed into it between tool results: settle it here, not at a turn start that may be an hour away.
    if (e.agentId === undefined) await heldSettle(st, $);
    if (e.agentId !== undefined || e.tool === OFF_LISTED || result.deny !== undefined) return result;
    try {
      const before = switchRead(await read($, SWITCH));
      // An errored result counts for no pace and carries no owed line; a refused write of the board says so there.
      if (result.isError === true) {
        const line = boardWriteRefused({ tool: e.tool, filePath: (e as { file_path?: unknown }).file_path }, await boardPath(st, $), before, st.turnAt);
        if (line === null) return result;
        plog(st, $, 'info', 'model-told', `1 line(s) added to a ${e.tool} result`, 'tool.call', { lines: [line.slice(0, 160)], chars: line.length });
        return { ...result, context: [...(result.context ?? []), line] };
      }
      const board = await boardAt(st, $), lines: string[] = [];
      st.steps += 1;
      st.sinceChange += 1;
      if (lineOwed(before, board.path)) {
        const law = await lawText(st, $);
        const lawFound = lawLookNeeded(before) && await lawInContext(st, $, law, 'tool.call');
        lines.push(...(await change(st, $, (s) => owedLines(s, law, s.hasLaw ?? lawFound, board))).lines);
      } else {
        const now = await $.clock.now(), pace: BoardPace = { changedAt: st.seen?.board.kind === 'absent' ? null : st.seen?.changedAt ?? null, remindedAt: st.remindedAt, steps: st.steps, sinceChange: st.sinceChange, unanswered: st.unanswered };
        const reminder = boardReminder(before, pace, now);
        if (reminder !== null) { lines.push(reminder); st.remindedAt = now; st.steps = 0; st.unanswered += 1; }
      }
      if (lines.length > 0) plog(st, $, 'info', 'model-told', `${lines.length} line(s) added to a ${e.tool} result`, 'tool.call', { lines: linesLogged(lines), chars: lines.join('\n').length });
      if (lines.length > 0) return { ...result, context: [...(result.context ?? []), ...lines] };
    } catch (error) {
      fault(st, $, 'warning', 'owed-line-failed', 'tool.call', error, `god-speed: adding the owed line to the tool result failed: ${message(error)}`);
    }
    return result;
  }).catch(($, e, next) => {
    if (next.called) return next(e);
    fault(st, $, 'warning', 'tool-look-failed', 'tool.call', next.error, `god-speed: reading god speed before a ${e.tool} call failed: ${message(next.error)}`);
    return e.tool === 'Skill' && skillNamesGodSpeed(e.skill) ? { deny: skillRefusal(OFF) } : next(e);
  });

  // A compaction is seen by the start it ends in, whoever performed it: a plugin above that answers session.compact
  // with its own messages never calls on, so session.compact would miss it. A sub-agent's names its agent_id.
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'compact' && e.agent_id === undefined) {
      try {
        await change(st, $, (s) => ({ next: switchCompacted(s) }));
        plog(st, $, 'info', 'compacted', 'the main chat was compacted: the next request restates god speed', 'classic.SessionStart', { isOn: st.isOn });
      }
      catch (error) { fault(st, $, 'error', 'compaction-unseen', 'classic.SessionStart', error, `god-speed: marking the compaction failed, the law may not come again: ${message(error)}`); }
    }
    // The pane outlasts /clear, whose new session has no board, and a resume inside the process raises no session.start:
    // each main-chat start fits the pane to its own board, and has the file watched.
    if (e.agent_id !== undefined) return next(e);
    if (e.source === 'resume') await recover(st, $);
    await boardLook(st, $, 'classic.SessionStart', true);
    const result = await next(e);
    return { ...result, watchPaths: [...(result.watchPaths ?? []), await boardPath(st, $)] };
  }).catch(($, e, next) => {
    fault(st, $, 'warning', 'board-unwatched', 'classic.SessionStart', next.error, `god-speed: watching the board failed, the pane follows the tool calls alone: ${message(next.error)}`);
    return next(e);
  });

  // Whatever writes the board outside a tool call: a background command, a script, the user's own editor.
  on('classic.FileChanged', async ($, e, next) => {
    await boardLook(st, $, 'classic.FileChanged');
    return next(e);
  }).catch(($, e, next) => next(e));

  // The user's own close holds until a later run changes the board; the plugin's and an unload's close say nothing.
  on('ui.close', { id: PANE }, async ($, e, next) => {
    const result = await next(e);
    if (e.origin.kind === 'person') {
      const now = await $.clock.now();
      await change(st, $, (s) => ({ next: switchPaneClosed(s, now) }));
      plog(st, $, 'info', 'pane-closed', "the user closed the board's pane", 'ui.close');
    }
    return result;
  }).catch(($, e, next) => {
    fault(st, $, 'warning', 'board-pane-failed', 'ui.close', next.error, `god-speed: noting that you closed the board's pane failed, it may open again: ${message(next.error)}`);
    return next(e);
  });

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) { st.turnAt = await $.clock.now(); await heldSettle(st, $); st.isWorking = true; tickerSync(st, $); }
    return next(e);
  });

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) { await boardLook(st, $, 'turn.complete'); await heldSettle(st, $); st.isWorking = false; tickerSync(st, $); }
    return next(e);
  });

  on('session.end', async ($, e, next) => {
    st.timer?.cancel();
    st.timer = undefined;
    st.isWorking = false;
    delete st.held;
    if (st.options.stateFile !== '') {
      // Off for other status lines; the switch as it stood rides along, for a resume of a turn that never ended.
      let kept: GodSpeed | undefined;
      try { kept = switchRead(await read($, SWITCH)); }
      catch (error) { fault(st, $, 'warning', 'state-file-unread', 'session.end', error, `god-speed: reading the switch at the end failed, the state file keeps no change: ${message(error)}`); }
      await writeStateFile(st, $, { ...OFF, since: await $.clock.now() }, kept);
    }
    st.fileSession = undefined;
    plog(st, $, 'info', 'ended', 'the session ended', 'session.end', { reason: e.reason, isOn: st.isOn, hasBoard: hasBoard(st) });
    await st.logWork;
    if (st.log !== undefined) await flushQueue($, st.log.queue);
    st.log = undefined;
    return next(e);
  });

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e);
    const s = switchRead(await read($, SWITCH));
    const place = s.needs.length === 0 ? 'closed' : await needsPlace(st, $);
    const layout = bandLayout(s, { columns: e.props.bodyColumns, now: await $.clock.now(), frame: await read($, FRAME), isWorking: e.props.isWorking, motion: st.options.motion, mode: st.options.band, needsPlace: place });
    if (layout === null) return next(e);
    const { Box, Button, Text } = $.ui.resolve(e);
    const gap = e.props.maxRows >= 2 ? 1 : 0;
    if (layout.kind === 'needs') return <Box flexDirection="row" marginTop={gap} paddingLeft={layout.indent}><Text bold color={st.options.color} wrap="truncate">{layout.text}</Text></Box>;
    if (layout.kind === 'off') {
      return (
        <Box flexDirection="row" marginTop={gap} paddingLeft={layout.indent}>
          <Button key="god-speed-on" plain onPress={() => bandPress(st, $, 'on')}>
            <Text dimColor wrap="truncate">{layout.text}</Text>
          </Button>
        </Box>
      );
    }
    const fill = st.options.color, ink = inkOn(fill);
    const tone = { strong: { bold: true, color: fill }, plain: { color: fill }, quiet: { color: fill, dimColor: true, italic: true }, sep: { dimColor: true }, success: { bold: true, color: 'success' }, error: { bold: true, color: 'error' } } as const;
    const pill = [
      <Text key="trail" color={fill} wrap="truncate">{layout.trail}</Text>,
      ...layout.title.map((piece, i) => <Text key={`t${i}`} bold color={piece.lit ? fill : ink} backgroundColor={piece.lit ? ink : fill} wrap="truncate">{piece.text}</Text>),
      layout.cap ? <Text key="cap" color={fill}>{CAP}</Text> : null,
    ];
    const facts = layout.facts.map((piece, i) => <Text key={`f${i}`} {...tone[piece.tone]} wrap="truncate">{piece.text}</Text>);
    // The model's outcome: the pill and its facts, pressed like the off row to turn god speed on again: one run of Text, all a button holds.
    if (layout.kind === 'outcome') {
      return (
        <Box flexDirection="row" marginTop={gap}>
          <Button key="god-speed-on" plain onPress={() => bandPress(st, $, 'on')}>
            <Text wrap="truncate">{pill}{facts}</Text>
          </Button>
        </Box>
      );
    }
    return (
      <Box flexDirection="row" marginTop={gap}>
        {pill}
        {facts}
        {layout.lift ? <Text key="lift-gap">{'  '}</Text> : null}
        {layout.lift ? <Button key="god-speed-lift" label={LIFT_LABEL} onPress={() => bandPress(st, $, 'off')} /> : null}
      </Box>
    );
  }).catch(($, e, next) => {
    drawFailed(st, $, 'band', next.error);
    return next(e);
  });

  // What only the user can give, then a rule, then the board as Markdown, in the look of the model's own replies; a file
  // it cannot show is one plain line. With no need open the pane is the board alone.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Markdown, Text } = $.ui.resolve(e);
    const { needs } = switchRead(await read($, SWITCH));
    if (st.seat !== e.props.placement) {
      st.seat = e.props.placement;
      // The band names the pane's place.
      if (needs.length > 0) redraw(st, $, 'ui.render');
    }
    // A reloaded plugin draws before any start or tool call looked at the file.
    if (st.seen === undefined) await boardLook(st, $, 'ui.render');
    const board = st.seen?.board;
    const plain = board === undefined ? 'The board could not be looked at; the plugin log says why.' : board.kind === 'fault' ? board.line : null;
    const page = plain !== null ? <Text wrap="wrap">{plain}</Text> : board?.kind === 'text' ? <Markdown text={board.text} /> : null;
    if (needs.length === 0) return <Box flexDirection="column" width={e.props.bodyColumns}>{page ?? <Text dimColor>No board yet.</Text>}</Box>;
    const mark = needs.length > 1;
    return (
      <Box flexDirection="column" width={e.props.bodyColumns}>
        <Box flexDirection="row"><Text bold color={st.options.color}>{`${NEEDS_DOT} Needs you`}</Text><Text dimColor>{`  ${needs.length}`}</Text></Box>
        {needs.map(({ need, meanwhile }, at) => (
          <Box key={`n${at}`} flexDirection="row" marginTop={1} paddingLeft={2} paddingRight={1}>
            {mark ? <Box width={3} flexShrink={0}><Text dimColor>{String(at + 1)}</Text></Box> : null}
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>
              <Text bold wrap="wrap">{need}</Text>
              {meanwhile === undefined ? null : <Text dimColor wrap="wrap">{`Meanwhile: ${meanwhile}`}</Text>}
            </Box>
          </Box>
        ))}
        {page === null ? null : <Box marginTop={1} marginBottom={1}><Text color="subtle" wrap="truncate">{'─'.repeat(e.props.bodyColumns)}</Text></Box>}
        {page}
      </Box>
    );
  }).catch(($, e, next) => {
    drawFailed(st, $, 'board', next.error);
    const { Box, Text } = $.ui.resolve(e);
    return <Box><Text wrap="wrap">{`The board could not be drawn: ${message(next.error)}`}</Text></Box>;
  });
};
