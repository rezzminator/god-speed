import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, RenderElement, Timer } from 'claude-code';
import { bandLayout, CAP, LIFT_LABEL } from '../src/band';
import { elements, type CardNode, type Press } from '../src/card';
import { inkOn } from '../src/color';
import { COMMAND_SPEC, commandHolder } from '../src/command';
import { askRefusal, lawBody, lawLookNeeded, lawNeedle, lineOwed, messagesHoldText, owedLines, promptContext, promptSwitch, skillNamesGodSpeed, skillRefusal } from '../src/context';
import { DEFAULT_STATE_FILE, resolveOptions, type Options } from '../src/options';
import { paneTree } from '../src/pane';
import { answerText, promptAppended, rulingAnswered, rulingCheck, rulingIdText, rulingLogged, rulingOfItem, rulingPinnedText, resetNote, RULINGS_EMPTY, rulingsEndLines, rulingsFileBase, rulingsFileText, rulingsKept, rulingsParse, rulingsReset, rulingsTold, rulingsUndone, stickyPressed, undoText, waitingOf, type Cleared, type Ruling, type RulingsLog, type RulingVerdict } from '../src/rulings';
import { skillListingWithout } from '../src/skill-listing';
import { levelRow, onScreen, pluginLogDir, PluginLogQueue, type FlushResult, type PluginLogIo, type PluginLogLevel } from '../src/plugin-log';
import { stateFileLine, stateFilePath } from '../src/state-file';
import { STICKY_EMPTY, stickyAdd, stickyCleared, stickyCountText, stickyIdText, stickyRead, stickyRemove, waitingText, type GodSpeedSticky, type GodSpeedStickyItem } from '../src/sticky';
import { commandRun, commandVerb, OFF, statusEntry, switchCompacted, switchOff, switchOn, switchRead, toastText, toolLift, type GodSpeed } from '../src/switch';
import { callRow, isResultDrawn, type CallProps } from '../src/tool-row';
import { ANSWER_TOOL, OFF_TOOL, RULING_TOOL, TOOL_TEXT, TOOLS } from '../src/tools';
import { VERSION } from '../src/version';
import { queueFate } from '../src/withdrawn';

// Thin adapter: every decision lives in src/. The switch is one $.state value kept with the transcript, so a resume
// and a compaction bring it back and a new session or /clear starts off. Only the user's typed prompt, the user's
// /god-speed and the user's press on the band turn it on; the model's god_speed_off turns it off, with the outcome the band shows. The sticky is a
// second $.state value kept the same way: a ruling logged with a question pins it, god_speed_answer takes it off; the Sticky pane draws both.
// The three tools (src/tools.ts) are offered to the main chat from its first request whatever the switch says, so the
// offer never changes mid-chat; a call the switch does not allow is refused at run.
// The rulings log is a file, not state, so it outlasts a compaction and /clear: one append-only JSON line an entry,
// per session beside the state file, drawn under the sticky's items and in the tools' transcript rows (src/tool-row.ts).
// A press there keeps a decision or puts its undo words in the prompt; the words count once the user sends them.
// Reset, pressed twice, appends one line that takes everything off the board; the next prompt of the user tells the model once.
// Every event of the switch, the sticky, the rulings and the pane is a row of the plugin log, a refusal and a press too.

const OFF_LISTED = `mcp__god-speed__${OFF_TOOL}` as const;
const RULING_LISTED = `mcp__god-speed__${RULING_TOOL}` as const;
const ANSWER_LISTED = `mcp__god-speed__${ANSWER_TOOL}` as const;
const GOD_SPEED_TOOLS: readonly string[] = [OFF_LISTED, RULING_LISTED, ANSWER_LISTED];
const PANE = 'sticky';
const PANE_TITLE = 'Sticky';
const COMMAND = COMMAND_SPEC.name;
/** The sweep's frame interval while a turn runs under god speed, and the band's refresh otherwise (its minutes). */
const FAST_MS = 150;
const SLOW_MS = 30_000;
/** A row's width while no surface has measured its own. */
const FALLBACK_COLUMNS = 100;
/** How long a pressed Reset waits for its second press. */
const RESET_ARM_MS = 5_000;

const SWITCH = atom({ plugin: 'god-speed', key: 'switch' } as const, OFF);
const STICKY = atom({ plugin: 'god-speed', key: 'sticky' } as const, STICKY_EMPTY);
const FRAME = atom({ plugin: 'god-speed', key: 'frame' } as const, 0);

type Log = { queue: PluginLogQueue; session?: string };
/** The rulings log as last read or written, for the session whose file `path` is under the option `stateFile`. */
type Rulings = { session: string; stateFile: string; path: string; log: RulingsLog };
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
  rulings?: Rulings;
  /** A user prompt typed over a running turn, its effect on the switch waiting for the transcript to say it was delivered; `told`: the reset it carries. */
  held?: { text: string; at: number; told?: Cleared };
  /** Reset was pressed once, `at`, and waits for the second press until its timer disarms it. */
  armed?: { at: number; timer: Timer };
  /** The switch's `since` of the god-speed run already reminded to log its rulings; undefined before the first reminder. */
  reminded?: number | null;
  /** The rows the user opened, by fold key, in the pane and the transcript. */
  opened: Set<string>;
  /** The drawings that failed, by part and cause, each logged once: a part is drawn again many times a second. */
  drawFailures: Set<string>;
  /** Lines the model is owed of what the user pressed or undid, sent with the next main-chat prompt or tool result. */
  notes: string[];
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
    plog(st, $, 'info', fate === 'withdrawn' ? 'prompt-withdrawn' : 'prompt-settled', `a prompt typed over a running turn was ${fate === 'withdrawn' ? 'pulled back' : 'taken in'}`, 'heldSettle', { fate });
    if (fate !== 'withdrawn' && held.told !== undefined) await resetTold(st, $, held.told);
    if (fate !== 'withdrawn') await promptUndoes(st, $, held.text);
    if (fate !== 'withdrawn') await change(st, $, (s) => ({ next: promptSwitch(s, { text: held.text, isUser: true, now: held.at }, st.options.patterns) }));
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

async function writeStateFile(st: State, $: EngineInterface, s: GodSpeed): Promise<void> {
  if (st.options.stateFile === '') return;
  try {
    const id = await $.session.id();
    await $.fs.write(stateFilePath(st.options.stateFile, id, await $.env.get('HOME')), stateFileLine(s));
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
 * Applies one step to the stored sticky, as `change` does for the switch, then opens or closes the pane. A second
 * function, not a parameter of `change`: the host keeps only a value written with a literal key.
 */
async function stickyChange<T extends { next: GodSpeedSticky }>(st: State, $: EngineInterface, step: (s: GodSpeedSticky) => T): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const stored = await $.state.get({ plugin: 'god-speed', key: 'sticky' });
    const before = stickyRead(stored.value);
    const out = step(before);
    if (out.next === before) return out;
    const written = await $.state.set({ plugin: 'god-speed', key: 'sticky' }, out.next, { ifVersion: stored.version, lasts: 'transcript' });
    if (written.isSet) {
      await paneSync(st, $, 'stickyChange');
      return out;
    }
    if (attempt >= 4) throw new Error('the sticky kept changing under five writes in a row');
  }
}

/** The pane is up while the sticky holds items or the log holds rulings: opened unasked when one lands, closed when both are empty. Never throws. */
async function paneSync(st: State, $: EngineInterface, where: string): Promise<void> {
  try {
    const sticky = stickyRead(await read($, STICKY));
    const { log } = await rulingsLoad(st, $);
    const isWanted = sticky.items.length > 0 || log.rulings.length > 0;
    const isUp = (await $.ui.panes()).some((pane) => pane.id === PANE);
    if (isWanted === isUp) return;
    if (isWanted) await $.ui.open({ id: PANE, title: PANE_TITLE });
    else await $.ui.close({ id: PANE });
    plog(st, $, 'info', isWanted ? 'pane-opened' : 'pane-closed', `the Sticky pane ${isWanted ? 'opened' : 'closed'}`, where, { pinned: sticky.items.length, rulings: log.rulings.length });
  } catch (error) {
    fault(st, $, 'warning', 'sticky-pane-failed', where, error, `god-speed: opening or closing the sticky pane failed: ${message(error)}`);
  }
}

/** The text of the session's rulings file, '' while it is absent. */
async function rulingsFileRead($: EngineInterface, path: string): Promise<string> {
  return (await $.fs.exists(path)) ? await $.fs.read(path) : '';
}

/**
 * The rulings log, read from its file once per session and state file (the state file's folder, its name
 * `rulings.{session}.jsonl`): a drawing may read it before the start read the options, so the option is part of the key.
 */
async function rulingsLoad(st: State, $: EngineInterface): Promise<Rulings> {
  const session = await $.session.id(), stateFile = st.options.stateFile;
  if (st.rulings?.session === session && st.rulings.stateFile === stateFile) return st.rulings;
  const path = stateFilePath(rulingsFileBase(stateFile, DEFAULT_STATE_FILE), session, await $.env.get('HOME'));
  const log = rulingsParse(await rulingsFileRead($, path));
  if (log.skipped > 0) plog(st, $, 'warning', 'rulings-lines-skipped', `god-speed: ${log.skipped} line(s) of ${path} did not parse and were skipped`, 'rulingsLoad', { path, skipped: log.skipped });
  const loaded: Rulings = { session, stateFile, path, log };
  if (st.options.stateFile === stateFile) st.rulings = loaded;
  return loaded;
}

/**
 * Appends the one line `step` words to the rulings file, read and written at one version (tried again when another
 * write came between), then fits the pane; resolves the step's answer, a refusal or null appending nothing.
 * shortcut: `$.fs` has no append, so a line lands by a conditional write of the whole file, read whole under the 4 MiB
 * read cap; a log nearing that size needs a ranged read or a rotation.
 * `isQuiet`: a line that changes nothing on the board leaves the pane as the user left it.
 */
async function rulingsChange<T extends { line: string; next: RulingsLog }>(st: State, $: EngineInterface, step: (log: RulingsLog) => T | { deny: string } | null, isQuiet = false): Promise<T | { deny: string } | null> {
  const { session, stateFile, path } = await rulingsLoad(st, $);
  for (let attempt = 0; ; attempt += 1) {
    const isThere = await $.fs.exists(path);
    const version = isThere ? (await $.fs.stat(path)).version : 0;
    if (version === undefined) throw new Error(`${path} answers no version to append at`);
    const before = isThere ? await $.fs.read(path) : '';
    const out = step(rulingsParse(before));
    if (out === null || 'deny' in out) return out;
    const written = await $.fs.write(path, rulingsFileText(before, out.line), { ifVersion: version });
    if (written.isSet) {
      st.rulings = { session, stateFile, path, log: out.next };
      if (isQuiet) return out;
      // The second press clears only what the first one was pressed over.
      resetDisarm(st, $);
      await paneSync(st, $, 'rulingsChange');
      redraw(st, $, 'rulingsChange');
      return out;
    }
    if (attempt >= 4) throw new Error(`${path} kept changing under five appends in a row`);
  }
}

/** Asks for every drawing again: the engine keeps the last one, and neither the log nor a fold is a $.state value. */
function redraw(st: State, $: EngineInterface, where: string): void {
  try { $.ui.invalidate('ui.render'); }
  catch (error) { fault(st, $, 'warning', 'sticky-pane-stale', where, error, `god-speed: the sticky pane may keep its old rulings: ${message(error)}`); }
}

/** After the user answered `targets` themselves: their items leave the sticky, the model is owed a line for those, and each answer is a log row. */
async function pressedSettle(st: State, $: EngineInterface, targets: readonly Ruling[], verdict: RulingVerdict, by: 'press' | 'prompt'): Promise<void> {
  let note = '';
  await stickyChange(st, $, (s) => { const out = stickyPressed(s, targets, verdict); note = out.note; return out; });
  if (note !== '') st.notes.push(note);
  for (const r of targets) plog(st, $, 'info', 'ruling-answered', `${rulingIdText(r.id)} ${verdict} by the user: ${r.name}`, 'pressedSettle', { ruling: r.id, verdict, by, was: r.state, ...(r.sticky === undefined ? {} : { sticky: r.sticky }) });
}

/** A sent prompt's undo lines: each ruling whose undo words it holds is flipped. Never throws: the prompt goes on, and the model reads the words anyway. */
async function promptUndoes(st: State, $: EngineInterface, prompt: string): Promise<void> {
  try {
    const now = await $.clock.now();
    if (rulingsUndone((await rulingsLoad(st, $)).log, prompt, now) === null) return;
    const out = await rulingsChange(st, $, (log) => rulingsUndone(log, prompt, now));
    if (out !== null && !('deny' in out)) await pressedSettle(st, $, out.targets, 'flipped', 'prompt');
  } catch (error) {
    fault(st, $, 'warning', 'undo-unlogged', 'promptUndoes', error, `god-speed: logging the undo in the prompt failed, the pane still shows the decision as standing: ${message(error)}`);
  }
}

/** The reset note owed to a prompt, null for none. Never throws: the prompt goes on. */
async function resetOwed(st: State, $: EngineInterface): Promise<{ note: string; told: Cleared } | null> {
  try {
    return resetNote((await rulingsLoad(st, $)).log, st.held?.told);
  } catch (error) {
    fault(st, $, 'warning', 'reset-note-failed', 'resetOwed', error, `god-speed: reading whether you cleared the board failed, the model is not told yet: ${message(error)}`);
    return null;
  }
}

/** Marks a reset told in the log file, so a reload does not say it again. Never throws. */
async function resetTold(st: State, $: EngineInterface, told: Cleared): Promise<void> {
  try {
    const now = await $.clock.now();
    await rulingsChange(st, $, (log) => rulingsTold(log, told, now), true);
  } catch (error) {
    fault(st, $, 'warning', 'reset-note-failed', 'resetTold', error, `god-speed: noting that the model was told of your Reset failed, it may be told again: ${message(error)}`);
  }
}

function resetDisarm(st: State, $: EngineInterface): void {
  if (st.armed === undefined) return;
  st.armed.timer.cancel();
  delete st.armed;
  redraw(st, $, 'resetDisarm');
}

/** A press on Reset: the first arms it, a second within `RESET_ARM_MS` clears the rulings and the pinned questions. */
async function resetPress(st: State, $: EngineInterface): Promise<void> {
  const now = await $.clock.now(), isSecond = st.armed !== undefined && now - st.armed.at < RESET_ARM_MS;
  resetDisarm(st, $);
  if (!isSecond) {
    st.armed = { at: now, timer: $.clock.after(RESET_ARM_MS, () => resetDisarm(st, $)) };
    plog(st, $, 'debug', 'reset-armed', 'Reset waits for its second press', 'resetPress');
    redraw(st, $, 'resetPress');
    return;
  }
  const items = stickyRead(await read($, STICKY)).items.map((item) => item.id);
  const out = await rulingsChange(st, $, (log) => rulingsReset(log, items, now));
  if (out === null || 'deny' in out) return pressIdle(st, $, { do: 'reset' });
  await stickyChange(st, $, (s) => ({ next: stickyCleared(s, out.cleared.items) }));
  plog(st, $, 'info', 'board-reset', 'the user cleared the board', 'resetPress', { rulings: out.cleared.rulings.length, items: out.cleared.items.length });
}

/** A press on a decision or question answered meanwhile, on a drawing not yet redrawn: nothing to do, and a row says so. */
function pressIdle(st: State, $: EngineInterface, press: Press): void {
  plog(st, $, 'info', 'press-idle', `the press on ${press.do} found nothing left to answer`, 'cardPress', { ...press });
  redraw(st, $, 'cardPress');
}

/** A press's words go in the prompt box, after what the user typed there; the user sends them. */
async function promptFill(st: State, $: EngineInterface, press: Extract<Press, { do: 'undo' | 'answer' }>): Promise<void> {
  const { log } = await rulingsLoad(st, $);
  let words: string | undefined, about: string, taken: string;
  if (press.do === 'undo') {
    const r = log.rulings.find((each) => each.id === press.id);
    words = r === undefined ? undefined : undoText(r);
    about = `the undo of ${rulingIdText(press.id)}`; taken = 'The undo is in your prompt: Enter sends it';
  } else {
    const item = stickyRead(await read($, STICKY)).items.find((each) => each.id === press.item);
    words = item === undefined ? undefined : answerText(item, rulingOfItem(log, item));
    about = `the answer to ${stickyIdText(press.item)}`; taken = 'Type your answer at the end of your prompt, then Enter';
  }
  if (words === undefined) return pressIdle(st, $, press);
  const added = promptAppended((await $.prompt.read()).text, words);
  const filled = added === '' ? { isFilled: true } : await $.prompt.fill({ text: added, mode: 'append' });
  plog(st, $, filled.isFilled ? 'info' : 'warning', filled.isFilled ? 'prompt-filled' : 'prompt-fill-refused', `${about} ${filled.isFilled ? 'is in the prompt' : 'did not reach the prompt'}`, 'promptFill', { ...press, wasThere: added === '', ...('refusal' in filled && filled.refusal !== undefined ? { refusal: filled.refusal } : {}) });
  $.ui.toast(filled.isFilled ? taken : `The prompt took no text. Type it yourself: ${words}`);
}

/** A press in the pane or on a transcript row; only the person presses. */
async function cardPress(st: State, $: EngineInterface, press: Press): Promise<void> {
  try {
    if (press.do === 'reset') return await resetPress(st, $);
    resetDisarm(st, $);
    if (press.do === 'fold') {
      const isOpened = !st.opened.delete(press.key);
      if (isOpened) st.opened.add(press.key);
      plog(st, $, 'debug', 'fold', `${press.key} ${isOpened ? 'opened' : 'closed'}`, 'cardPress');
      redraw(st, $, 'cardPress');
    } else if (press.do !== 'keep') {
      await promptFill(st, $, press);
    } else {
      const now = await $.clock.now(), out = await rulingsChange(st, $, (log) => rulingsKept(log, press.ids, now));
      if (out === null || 'deny' in out) pressIdle(st, $, press);
      else await pressedSettle(st, $, out.targets, 'kept', 'press');
    }
  } catch (error) {
    fault(st, $, 'error', 'card-press-failed', 'cardPress', error, `god-speed: the press on ${press.do} failed: ${message(error)}`);
  }
}

/** `/god-speed decisions` and a press on the band's count: the pane, opened whatever closed it. */
async function paneOpen(st: State, $: EngineInterface, where: 'command.run' | 'band'): Promise<string> {
  const sticky = stickyRead(await read($, STICKY)), { log } = await rulingsLoad(st, $);
  if (sticky.items.length === 0 && log.rulings.length === 0) return 'No decision logged in this chat.';
  try {
    await $.ui.open({ id: PANE, title: PANE_TITLE });
    plog(st, $, 'info', 'pane-opened', 'the user opened the Sticky pane', where, { pinned: sticky.items.length, rulings: log.rulings.length });
  } catch (error) {
    fault(st, $, 'warning', 'sticky-pane-failed', where, error, `god-speed: opening the sticky pane failed: ${message(error)}`);
  }
  return `${waitingText(waitingOf(log, sticky))}, in the Sticky pane.`;
}

/** The log as last read, empty before the first read. */
function rulingsKnown(st: State): RulingsLog {
  return st.rulings?.log ?? RULINGS_EMPTY;
}

/** Logs the user's verdict on the ruling a removed item carried; the answer's added words, '' for none. Never throws. */
async function stickyRulingAnswer(st: State, $: EngineInterface, item: GodSpeedStickyItem | undefined, input: { outcome?: unknown; verdict?: unknown }, now: number): Promise<string> {
  if (item?.ruling === undefined || (input.verdict !== 'kept' && input.verdict !== 'flipped')) return '';
  const verdict = input.verdict, outcome = typeof input.outcome === 'string' ? input.outcome : '';
  try {
    const out = await rulingsChange(st, $, (log) => rulingAnswered(log, { sticky: item.id, verdict, outcome, now }));
    return out !== null && !('deny' in out) ? ` ${out.text}` : '';
  } catch (error) {
    fault(st, $, 'warning', 'rulings-append-failed', 'stickyRulingAnswer', error, `god-speed: logging the verdict on the ruling of ${stickyIdText(item.id)} failed: ${message(error)}`);
    return TOOL_TEXT.answerUnlogged;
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

/** The lines owed for what the user pressed since the model's last request, handed over once. */
function notesTake(st: State): string[] {
  return st.notes.splice(0);
}

/** A drawing's plain nodes as the surface's elements, each button running its own press; a node `part` cannot draw is left out and logged. */
function drawn(st: State, $: EngineInterface, ui: Record<'Box' | 'Text' | 'Button', (props: never) => unknown>, tree: CardNode, part: string): unknown {
  return elements(tree, (node, children) => {
    const press = node.press;
    return ui[node.type]({ ...node.props, ...(children.length === 0 ? {} : { children }), ...(press === undefined ? {} : { onPress: () => cardPress(st, $, press) }) } as never);
  }, (error) => drawFailed(st, $, part, error));
}

/** A drawing that broke: Claude Code's own shows in its place, and the cause is a row once. */
function drawFailed(st: State, $: EngineInterface, part: string, error: unknown): void {
  const key = `${part}: ${message(error)}`;
  if (st.drawFailures.has(key)) return;
  st.drawFailures.add(key);
  fault(st, $, 'warning', 'draw-failed', 'ui.render', error, `god-speed: drawing the ${part} failed: ${message(error)}`);
}

const isUserOrigin = (kind: string): boolean => kind === 'composer' || kind === 'bridge';

export const register: Register = (on, config) => {
  const st: State = { options: resolveOptions({}), isWorking: false, isOn: false, logWork: Promise.resolve(), logFailed: false, isHeld: false, isUnbound: false, opened: new Set(), drawFailures: new Set(), notes: [] };

  on('session.start', async ($, e, next) => {
    try {
      await loadOptions(st, $, config);
      await offer(st, $);
      await paneSync(st, $, 'session.start');
      const s = switchRead(await read($, SWITCH));
      st.isOn = s.isOn;
      if (st.options.statusLine) $.ui.status(statusEntry(s));
      await writeStateFile(st, $, s);
      tickerSync(st, $);
      plog(st, $, 'info', 'started', `god-speed ${VERSION} started, god speed ${s.isOn ? 'on' : 'off'}`, 'session.start', { isOn: s.isOn, rulings: rulingsKnown(st).rulings.length, band: st.options.band, isHeld: st.isHeld });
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
        if (st.held?.told !== undefined) await resetTold(st, $, st.held.told);
        if (st.held !== undefined) await promptUndoes(st, $, st.held.text);
        if (st.held !== undefined) await change(st, $, (s) => ({ next: promptSwitch(s, { text: st.held!.text, isUser: true, now: st.held!.at }, st.options.patterns) }));
        st.held = { text: e.text, at: now };
        plog(st, $, 'debug', 'prompt-held', 'a prompt typed over a running turn waits to be taken in', 'prompt.submit');
      } else if (isUser) await promptUndoes(st, $, e.text);
      const prompt = { text: e.text, isUser: isUser && !isQueued, now };
      const lawFound = lawLookNeeded(promptSwitch(switchRead(await read($, SWITCH)), prompt, st.options.patterns)) && await lawInContext(st, $, law, 'prompt.submit');
      const sticky = stickyRead(await read($, STICKY));
      const out = await change(st, $, (s) => promptContext(s, prompt, st.options.patterns, law, lawFound, sticky, rulingsKnown(st)));
      if (st.options.stateFile !== '' && st.fileSession !== (await $.session.id())) await writeStateFile(st, $, out.next);
      // A queued prompt carries the reset note too, marked told only once it is taken in.
      const reset = isUser ? await resetOwed(st, $) : null;
      const context = [...out.context, ...(isQueued ? [] : notesTake(st)), ...(reset === null ? [] : [reset.note])];
      if (reset !== null) {
        if (!isQueued) await resetTold(st, $, reset.told);
        else if (st.held !== undefined) st.held.told = reset.told;
      }
      if (isUser && out.next.isOn) plog(st, $, 'debug', 'request', `request ${out.next.requests} under god speed`, 'prompt.submit', { requests: out.next.requests });
      if (context.length > 0) plog(st, $, 'info', 'model-told', `${context.length} line(s) added to a prompt`, 'prompt.submit', { lines: context.map((line) => line.split('\n')[0]!.slice(0, 160)), chars: context.join('\n').length });
      if (context.length > 0) return next({ ...e, context: [...(e.context ?? []), ...context] });
    } catch (error) {
      fault(st, $, 'error', 'prompt-failed', 'prompt.submit', error, `god-speed: reading the prompt failed, god speed is unchanged: ${message(error)}`);
    }
    return next(e);
  }).catch(($, e, next) => next(e));

  on('command.run', { command: COMMAND }, async ($, e) => {
    const now = await $.clock.now();
    const decisions = commandVerb(e.args) === 'decisions' ? await paneOpen(st, $, 'command.run') : '';
    const out = await change(st, $, (s) => commandRun(s, e.args, isUserOrigin(e.origin.kind), now, st.isHeld, decisions));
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

  // Every tool is offered to the main chat whatever the switch says, never to a sub-agent; tool.run refuses one that
  // calls it anyway. The answer reads nothing that changes, so the offer made at a loop's first request holds.
  on('tool.offer', { tool: /^mcp__god-speed__/ }, ($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)))
    .catch(($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)));

  on('tool.run', { tool: OFF_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const input = e as unknown as { status?: unknown; reason?: unknown; noRulings?: unknown };
    const sticky = stickyRead(await read($, STICKY));
    let log: RulingsLog | null = null;
    try {
      log = (await rulingsLoad(st, $)).log;
    } catch (error) {
      fault(st, $, 'warning', 'rulings-read-failed', 'tool.run', error, `god-speed: reading the rulings log failed, so god_speed_off ended without listing it: ${message(error)}`);
    }
    const known = log;
    let answer: { deny: string } | { text: string } = { deny: TOOL_TEXT.noAnswer };
    await change(st, $, (s) => {
      const out = toolLift(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), status: input.status, reason: input.reason, noRulings: input.noRulings, now }, known === null ? null : rulingsEndLines(known, sticky, s.since));
      answer = out;
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return refused(st, $, 'off-refused', 'tool.run', settled.deny, { status: input.status, agentId: e.agentId });
    return { result: settled.text, content: [{ type: 'text', text: settled.text }] };
  }).catch(($, e, next) => toolFailed(st, $, OFF_TOOL, next.error, TOOL_TEXT.offFailed));

  // A ruling: logged god speed on or off, the switch untouched; with a question, pinned first so its log line names the item.
  on('tool.run', { tool: RULING_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const input = e as unknown as { kind?: unknown; name?: unknown; asked?: unknown; did?: unknown; undo?: unknown; reversal?: unknown; question?: unknown };
    const call = rulingCheck({ ...(e.agentId === undefined ? {} : { agentId: e.agentId }), kind: input.kind, name: input.name, asked: input.asked, did: input.did, undo: input.undo, reversal: input.reversal, question: input.question });
    if ('deny' in call) return refused(st, $, 'ruling-refused', 'tool.run', call.deny, { kind: input.kind, name: input.name, agentId: e.agentId });
    let pinned: { item: GodSpeedStickyItem; count: number } | undefined;
    if (call.question !== '') {
      await stickyChange(st, $, (s) => {
        const out = stickyAdd(s, { question: call.question, ruling: call.did, now });
        pinned = { item: out.item, count: out.next.items.length };
        return out;
      });
    }
    const pin = pinned as { item: GodSpeedStickyItem; count: number } | undefined;
    let text: string;
    try {
      const out = await rulingsChange(st, $, (log) => rulingLogged(log, { name: call.name, kind: call.kind, asked: call.asked, did: call.did, undo: call.undo, reversal: call.reversal, ...(pin === undefined ? {} : { sticky: pin.item.id }), now }));
      if (out === null || 'deny' in out) throw new Error('the log refused the line');
      plog(st, $, 'info', 'ruling-logged', `${rulingIdText(out.id)} ${call.kind}: ${call.name}`, 'tool.run', { ruling: out.id, kind: call.kind, reversal: call.reversal, name: call.name, did: call.did, ...(pin === undefined ? {} : { sticky: pin.item.id, question: call.question }) });
      text = pin === undefined ? out.text : rulingPinnedText(out, pin.item.id, pin.count);
    } catch (error) {
      if (pin === undefined) throw error;
      fault(st, $, 'warning', 'rulings-append-failed', 'tool.run', error, `god-speed: logging the ruling of ${stickyIdText(pin.item.id)} failed: ${message(error)}`);
      text = TOOL_TEXT.rulingUnlogged(stickyIdText(pin.item.id), stickyCountText(pin.count));
    }
    return { result: text, content: [{ type: 'text', text }] };
  }).catch(($, e, next) => toolFailed(st, $, RULING_TOOL, next.error, TOOL_TEXT.rulingFailed));

  // An answer: takes a pinned item off, god speed on or off, logging the user's verdict on its ruling.
  on('tool.run', { tool: ANSWER_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const input = e as unknown as { id?: unknown; outcome?: unknown; verdict?: unknown };
    let answer: { deny: string } | { text: string } = { deny: TOOL_TEXT.noAnswer };
    let removed: GodSpeedStickyItem | undefined;
    let cleared: number[] = [];
    try { cleared = (await rulingsLoad(st, $)).log.reset?.items ?? []; }
    catch (error) { fault(st, $, 'warning', 'rulings-read-failed', 'tool.run', error, `god-speed: reading the rulings log failed, so a cleared item reads as unknown: ${message(error)}`); }
    await stickyChange(st, $, (s) => {
      const out = stickyRemove(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), id: input.id, outcome: input.outcome, verdict: input.verdict, cleared });
      answer = out;
      removed = 'deny' in out ? undefined : s.items.find((item) => item.id === input.id);
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return refused(st, $, 'answer-refused', 'tool.run', settled.deny, { id: input.id, agentId: e.agentId });
    const text = settled.text + await stickyRulingAnswer(st, $, removed as GodSpeedStickyItem | undefined, input, now);
    plog(st, $, 'info', 'ruling-answered', text, 'tool.run', { sticky: input.id, verdict: input.verdict, outcome: input.outcome, by: 'model' });
    return { result: text, content: [{ type: 'text', text }] };
  }).catch(($, e, next) => toolFailed(st, $, ANSWER_TOOL, next.error, TOOL_TEXT.answerFailed));

  // A Skill call naming the law loads nothing: off, only the user turns it on; on, the law is already here.
  // Every other main-chat tool result carries a line owed mid-turn.
  // A main-chat AskUserQuestion under god speed is refused: the fork is the model's to decide and log.
  on('tool.call', async ($, e, next) => {
    if (e.tool === 'Skill' && skillNamesGodSpeed(e.skill)) return refused(st, $, 'skill-refused', 'tool.call', skillRefusal(switchRead(await read($, SWITCH))), { agentId: e.agentId });
    if (e.tool === 'AskUserQuestion') {
      const deny = askRefusal(switchRead(await read($, SWITCH)), e.agentId);
      if (deny !== null) return refused(st, $, 'question-refused', 'tool.call', deny, { questions: (e as { questions?: unknown }).questions });
    }
    const result = await next(e);
    // A prompt typed over the turn is absorbed into it between tool results: settle it here, not at a turn start that may be an hour away.
    if (e.agentId === undefined) await heldSettle(st, $);
    if (e.agentId !== undefined || e.tool === OFF_LISTED || result.deny !== undefined || result.isError === true) return result;
    try {
      const before = switchRead(await read($, SWITCH));
      const lines: string[] = notesTake(st);
      const known = rulingsKnown(st);
      const loggedSince = [...known.rulings, ...(known.reset?.rulings ?? [])].some((r) => before.since !== null && Date.parse(r.at) >= before.since);
      if (before.isOn && !GOD_SPEED_TOOLS.includes(e.tool) && st.reminded !== before.since && !loggedSince) {
        st.reminded = before.since;
        lines.push(TOOL_TEXT.remind);
      }
      if (lineOwed(before)) {
        const law = await lawText(st, $);
        const lawFound = lawLookNeeded(before) && await lawInContext(st, $, law, 'tool.call');
        const sticky = stickyRead(await read($, STICKY));
        lines.push(...(await change(st, $, (s) => owedLines(s, law, s.hasLaw ?? lawFound, sticky, rulingsKnown(st)))).lines);
      }
      if (lines.length > 0) plog(st, $, 'info', 'model-told', `${lines.length} line(s) added to a ${e.tool} result`, 'tool.call', { lines: lines.map((line) => line.split('\n')[0]!.slice(0, 160)), chars: lines.join('\n').length });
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
    // The pane outlasts /clear, which starts the sticky empty, and a resume inside the process raises no session.start:
    // each main-chat start fits the pane to the sticky it holds.
    if (e.agent_id === undefined) await paneSync(st, $, 'classic.SessionStart');
    return next(e);
  }).catch(($, e, next) => next(e));

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) { await heldSettle(st, $); st.isWorking = true; tickerSync(st, $); }
    return next(e);
  });

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) { await heldSettle(st, $); st.isWorking = false; tickerSync(st, $); }
    return next(e);
  });

  on('session.end', async ($, e, next) => {
    st.armed?.timer.cancel();
    delete st.armed;
    st.timer?.cancel();
    st.timer = undefined;
    st.isWorking = false;
    if (st.options.stateFile !== '') await writeStateFile(st, $, { ...OFF, since: await $.clock.now() });
    st.fileSession = undefined;
    plog(st, $, 'info', 'ended', 'the session ended', 'session.end', { reason: e.reason, isOn: st.isOn, rulings: rulingsKnown(st).rulings.length });
    await st.logWork;
    if (st.log !== undefined) await flushQueue($, st.log.queue);
    st.log = undefined;
    return next(e);
  });

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e);
    const s = switchRead(await read($, SWITCH));
    // Loaded here too: a reloaded plugin draws before any start or tool call read the file.
    let log = rulingsKnown(st);
    try { log = (await rulingsLoad(st, $)).log; }
    catch (error) { drawFailed(st, $, 'band counts', error); }
    const waiting = waitingOf(log, stickyRead(await read($, STICKY)));
    const isPaneShown = !s.isOn && waiting.needing + waiting.toReview > 0 && (await $.ui.panes()).some((pane) => pane.id === PANE && pane.isShown);
    const layout = bandLayout(s, { columns: e.props.bodyColumns, now: await $.clock.now(), frame: await read($, FRAME), isWorking: e.props.isWorking, motion: st.options.motion, mode: st.options.band, ...waiting, isPaneShown });
    if (layout === null) return next(e);
    const { Box, Button, Text } = $.ui.resolve(e);
    const gap = e.props.maxRows >= 2 ? 1 : 0;
    if (layout.kind === 'off') {
      return (
        <Box flexDirection="row" marginTop={gap} paddingLeft={layout.indent}>
          {layout.text === '' ? null : <Button key="god-speed-on" plain onPress={() => bandPress(st, $, 'on')}>
            <Text dimColor wrap="truncate">{layout.text}</Text>
          </Button>}
          {layout.waiting === '' ? null : <Button key="god-speed-pane" plain onPress={() => paneOpen(st, $, 'band')}>
            <Text wrap="truncate"><Text dimColor>{layout.lead}</Text><Text bold color={st.options.color}>{layout.waiting}</Text><Text dimColor>{layout.hint}</Text></Text>
          </Button>}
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
    const facts = layout.facts.map((piece, i) => {
      const fact = <Text key={`f${i}`} {...tone[piece.tone]} wrap="truncate">{piece.text}</Text>;
      return piece.isPane === true ? <Button key={`god-speed-pane-${i}`} plain onPress={() => paneOpen(st, $, 'band')}>{fact}</Button> : fact;
    });
    // The model's outcome: the pill, pressed like the off row to turn god speed on again, then what waits on the user,
    // pressed to open the pane. The pill is one run of Text, all a button holds, so it sits where it does while on.
    if (layout.kind === 'outcome') {
      const at = layout.facts.findIndex((piece) => piece.isPane === true), head = at < 0 ? facts.length : at;
      return (
        <Box flexDirection="row" marginTop={gap}>
          <Button key="god-speed-on" plain onPress={() => bandPress(st, $, 'on')}>
            <Text wrap="truncate">{pill}{facts.slice(0, head)}</Text>
          </Button>
          {facts.slice(head)}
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

  // The Sticky pane, and the three tools' calls in the transcript: trees worded in src/pane.ts and src/tool-row.ts.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e), { Box, Text } = ui;
    const sticky = stickyRead(await read($, STICKY));
    // Loaded here too: a reloaded plugin draws before any start or tool call read the file.
    const { log } = await rulingsLoad(st, $);
    if (sticky.items.length === 0 && log.rulings.length === 0) return <Box><Text dimColor>Nothing on the sticky.</Text></Box>;
    return drawn(st, $, ui as never, paneTree(sticky, log, { columns: e.props.bodyColumns, rows: e.props.scroll.bodyRows, now: await $.clock.now(), opened: st.opened, isResetArmed: st.armed !== undefined }), 'Sticky pane') as RenderElement;
  }).catch(($, e, next) => {
    drawFailed(st, $, 'Sticky pane', next.error);
    return next(e);
  });

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const props = e.props as CallProps;
    if (!GOD_SPEED_TOOLS.includes(props.tool)) return next(e);
    const { log } = await rulingsLoad(st, $);
    const tree = callRow(props, log, stickyRead(await read($, STICKY)), { columns: e.viewport?.columns ?? FALLBACK_COLUMNS, now: await $.clock.now(), opened: st.opened });
    return tree === undefined ? next(e) : drawn(st, $, $.ui.resolve(e) as never, tree, 'tool row') as RenderElement;
  }).catch(($, e, next) => {
    drawFailed(st, $, 'tool row', next.error);
    return next(e);
  });

  on('ui.render', { component: 'ToolResult' }, ($, e, next) => {
    if (!GOD_SPEED_TOOLS.includes(e.props.tool) || !isResultDrawn(e.props as CallProps)) return next(e);
    const { Box } = $.ui.resolve(e);
    return <Box display="none" />;
  });
};
