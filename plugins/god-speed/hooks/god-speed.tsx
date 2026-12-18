import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, Timer } from 'claude-code';
import { bandLayout, CAP, LIFT_LABEL } from '../src/band';
import { inkOn } from '../src/color';
import { COMMAND_SPEC, commandHolder } from '../src/command';
import { lawBody, lawLookNeeded, lawNeedle, lineOwed, messagesHoldText, owedLines, promptContext, promptSwitch, skillNamesGodSpeed, skillRefusal } from '../src/context';
import { DEFAULT_STATE_FILE, resolveOptions, type Options } from '../src/options';
import { paneLayout, paneOlderText, rulingAdd, rulingAnswered, rulingIdText, rulingLogged, RULINGS_EMPTY, rulingsCountText, rulingsFileBase, rulingsFileText, rulingsParse, type RulingsLog } from '../src/rulings';
import { skillListingWithout } from '../src/skill-listing';
import { levelRow, onScreen, pluginLogDir, PluginLogQueue, type FlushResult, type PluginLogIo, type PluginLogLevel } from '../src/plugin-log';
import { stateFileLine, stateFilePath } from '../src/state-file';
import { field, STICKY_EMPTY, stickyAdd, stickyHeading, stickyIdText, stickyOffered, stickyRead, stickyRemove, type GodSpeedSticky, type GodSpeedStickyItem } from '../src/sticky';
import { commandRun, OFF, statusEntry, STATUSES, switchCompacted, switchOff, switchOn, switchRead, toastText, toolLift, type GodSpeed } from '../src/switch';
import { VERSION } from '../src/version';
import { queueFate } from '../src/withdrawn';

// Thin adapter: every decision lives in src/. The switch is one $.state value kept with the transcript, so a resume
// and a compaction bring it back and a new session or /clear starts off. Only the user's typed prompt, the user's
// /god-speed and the user's press on the band turn it on; the model's god_speed_off turns it off, with the outcome the band shows. The sticky is a
// second $.state value kept the same way: the model's two sticky tools pin and unpin items, drawn in the Sticky pane.
// The rulings log is a file, not state, so it outlasts a compaction and /clear: one append-only JSON line an entry,
// per session beside the state file, drawn under the sticky's items.

const TOOL = 'god_speed_off';
const TOOL_LISTED = 'mcp__god-speed__god_speed_off';
const STICKY_ADD = 'god_speed_sticky_add';
const STICKY_REMOVE = 'god_speed_sticky_remove';
const STICKY_ADD_LISTED = 'mcp__god-speed__god_speed_sticky_add';
const STICKY_REMOVE_LISTED = 'mcp__god-speed__god_speed_sticky_remove';
const RULING_ADD = 'god_speed_ruling_add';
const RULING_ADD_LISTED = 'mcp__god-speed__god_speed_ruling_add';
const PANE = 'sticky';
const PANE_TITLE = 'Sticky';
const COMMAND = COMMAND_SPEC.name;
/** The sweep's frame interval while a turn runs under god speed, and the band's refresh otherwise (its minutes). */
const FAST_MS = 150;
const SLOW_MS = 30_000;

const SWITCH = atom({ plugin: 'god-speed', key: 'switch' } as const, OFF);
const STICKY = atom({ plugin: 'god-speed', key: 'sticky' } as const, STICKY_EMPTY);
const FRAME = atom({ plugin: 'god-speed', key: 'frame' } as const, 0);

const TOOL_DESCRIPTION = 'Ends god speed — call it last, right before the report, once the work god speed carried is done (resolved) or stopped on a blocker with everything else finished (blocked); when the user lifts it in words (lifted); when the prompt that turned it on only quoted or asked about the phrase (not-an-order). Not while work or agents still run; it never turns god speed on. Main chat only: a sub-agent is refused. Example: {"status": "resolved", "reason": "export built, 214 tests pass"}. Answers one line: god speed is off; already off says so and changes nothing; a refusal comes back as an error.';

const STICKY_ADD_DESCRIPTION = 'Under god speed, pin to the sticky (a pane the user reads at the chat\'s right) a question you would have asked the user, or an open thread only the user can close: a discussion the user left unsettled when their prompt turned to other work is one, pinned in that turn. Decide a question meanwhile, put that ruling in `ruling` with its short `name`, and keep working. Not for a fork the request or project already answers, nor a status note. Main chat only. Example: {"kind": "question", "text": "Keep the old /export route beside the new one?", "ruling": "kept it behind export.legacy; delete that key to drop it", "name": "Legacy export route"}. Answers one line with the item\'s number and the count, e.g. "Pinned S3; 3 on the sticky."; a refusal comes back as an error.';
const NAME_DESCRIPTION = 'The ruling\'s short name, 4 words at most, as the pane lists it.';
const STICKY_REMOVE_DESCRIPTION = 'Take an item off the sticky once the user answered it (after applying the answer) or the thread closed; for an item pinned with a ruling, say in `verdict` whether the user kept it or flipped it. Main chat only. Example: {"id": 3, "outcome": "user wants the old route gone: deleted export.legacy", "verdict": "flipped"}. Answers one line with the count left; an id not on the sticky is an error naming the open ids.';
const RULING_ADD_DESCRIPTION = 'Under god speed, log a fork you settled alone, so the user sees in the Sticky pane what was decided for them. Every load-bearing fork you decide goes here, under a short name; a question that needs the user goes on the sticky with its ruling instead (god_speed_sticky_add logs that ruling itself). Main chat only. Example: {"name": "Compaction window fallback", "text": "Kept the fixed 100k window as a fallback behind compact.window."}. Answers one line with the ruling\'s number and the count, e.g. "Logged R4; 4 rulings (4 live)."; a refusal comes back as an error.';

type Log = { queue: PluginLogQueue; session?: string };
/** The rulings log as last read or written, for the session whose file `path` is. */
type Rulings = { session: string; path: string; log: RulingsLog };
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
  rulings?: Rulings;
  /** A user prompt typed over a running turn, its effect on the switch waiting for the transcript to say it was delivered. */
  held?: { text: string; at: number };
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
  } catch (error) {
    delete st.held;
    fault(st, $, 'error', 'prompt-failed', 'prompt.submit', error, `god-speed: settling a queued prompt failed, god speed is unchanged: ${message(error)}`);
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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
    if (isWanted && !isUp) await $.ui.open({ id: PANE, title: PANE_TITLE });
    if (!isWanted && isUp) await $.ui.close({ id: PANE });
  } catch (error) {
    fault(st, $, 'warning', 'sticky-pane-failed', where, error, `god-speed: opening or closing the sticky pane failed: ${message(error)}`);
  }
}

/** The text of the session's rulings file, '' while it is absent. */
async function rulingsFileRead($: EngineInterface, path: string): Promise<string> {
  return (await $.fs.exists(path)) ? await $.fs.read(path) : '';
}

/** The rulings log, read from its file once per session (the state file's folder, its name `rulings.{session}.jsonl`). */
async function rulingsLoad(st: State, $: EngineInterface): Promise<Rulings> {
  const session = await $.session.id();
  if (st.rulings?.session === session) return st.rulings;
  const path = stateFilePath(rulingsFileBase(st.options.stateFile, DEFAULT_STATE_FILE), session, await $.env.get('HOME'));
  const log = rulingsParse(await rulingsFileRead($, path));
  if (log.skipped > 0) plog(st, $, 'warning', 'rulings-lines-skipped', `god-speed: ${log.skipped} line(s) of ${path} did not parse and were skipped`, 'rulingsLoad', { path, skipped: log.skipped });
  st.rulings = { session, path, log };
  return st.rulings;
}

/**
 * Appends the one line `step` words to the rulings file, read and written at one version (tried again when another
 * write came between), then fits the pane; resolves the step's answer, a refusal or null appending nothing.
 * shortcut: `$.fs` has no append, so a line lands by a conditional write of the whole file, read whole under the 4 MiB
 * read cap; a log nearing that size needs a ranged read or a rotation.
 */
async function rulingsChange<T extends { line: string; next: RulingsLog }>(st: State, $: EngineInterface, step: (log: RulingsLog) => T | { deny: string } | null): Promise<T | { deny: string } | null> {
  const { session, path } = await rulingsLoad(st, $);
  for (let attempt = 0; ; attempt += 1) {
    const isThere = await $.fs.exists(path);
    const version = isThere ? (await $.fs.stat(path)).version : 0;
    if (version === undefined) throw new Error(`${path} answers no version to append at`);
    const before = isThere ? await $.fs.read(path) : '';
    const out = step(rulingsParse(before));
    if (out === null || 'deny' in out) return out;
    const written = await $.fs.write(path, rulingsFileText(before, out.line), { ifVersion: version });
    if (written.isSet) {
      st.rulings = { session, path, log: out.next };
      await paneSync(st, $, 'rulingsChange');
      return out;
    }
    if (attempt >= 4) throw new Error(`${path} kept changing under five appends in a row`);
  }
}

/** The log as last read, empty before the first read. */
function rulingsKnown(st: State): RulingsLog {
  return st.rulings?.log ?? RULINGS_EMPTY;
}

/** Whether the sticky tools are offered: god speed on, or items still pinned. */
async function stickyIsOffered($: EngineInterface): Promise<boolean> {
  return stickyOffered(switchRead(await read($, SWITCH)).isOn, stickyRead(await read($, STICKY)));
}

/** Logs the ruling an item was pinned with, linked to it; the answer's added words, '' for none. Never throws. */
async function stickyRulingLog(st: State, $: EngineInterface, item: GodSpeedStickyItem | undefined, name: string, now: number): Promise<string> {
  if (item?.ruling === undefined) return '';
  const ruling = item.ruling;
  try {
    const out = await rulingsChange(st, $, (log) => rulingLogged(log, { name, text: ruling, sticky: item.id, now }));
    return out !== null && 'id' in out ? ` Logged its ruling as ${rulingIdText(out.id)}.` : '';
  } catch (error) {
    fault(st, $, 'warning', 'rulings-append-failed', 'stickyRulingLog', error, `god-speed: logging the ruling of ${stickyIdText(item.id)} failed: ${message(error)}`);
    return ' Its ruling could not be logged; name it in your report.';
  }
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
    return ' The verdict could not be logged; name it in your report.';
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

const isUserOrigin = (kind: string): boolean => kind === 'composer' || kind === 'bridge';

export const register: Register = (on, config) => {
  const st: State = { options: resolveOptions({}), isWorking: false, isOn: false, logWork: Promise.resolve(), logFailed: false, isHeld: false };

  on('session.start', async ($, e, next) => {
    try {
      await loadOptions(st, $, config);
      await $.tool.register({
        name: TOOL,
        description: TOOL_DESCRIPTION,
        isDeferred: false,
        inputSchema: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: [...STATUSES], description: 'How god speed ends; the user reads it in the band.' },
            reason: { type: 'string', maxLength: 200, description: 'One line the user reads beside the status: what was delivered, what blocks it and what that needs, or what the user said.' },
          },
          required: ['status', 'reason'],
          additionalProperties: false,
        },
      });
      await $.tool.register({
        name: STICKY_ADD,
        description: STICKY_ADD_DESCRIPTION,
        isDeferred: false,
        inputSchema: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['question', 'thread'], description: 'question: one you would have asked the user; thread: open work only the user can close.' },
            text: { type: 'string', maxLength: 300, description: 'The question or the thread, as the user should read it.' },
            ruling: { type: 'string', maxLength: 200, description: 'For a question: what you went with meanwhile and how to flip it.' },
            name: { type: 'string', maxLength: 40, description: NAME_DESCRIPTION },
          },
          required: ['kind', 'text'],
          additionalProperties: false,
        },
      });
      await $.tool.register({
        name: STICKY_REMOVE,
        description: STICKY_REMOVE_DESCRIPTION,
        isDeferred: false,
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'integer', minimum: 1, description: 'The item\'s number: 3 for S3.' },
            outcome: { type: 'string', maxLength: 200, description: 'How the user\'s answer was applied, or why the thread closed.' },
            verdict: { type: 'string', enum: ['kept', 'flipped'], description: 'For an item pinned with a ruling: whether the user kept it or flipped it.' },
          },
          required: ['id', 'outcome'],
          additionalProperties: false,
        },
      });
      await $.tool.register({
        name: RULING_ADD,
        description: RULING_ADD_DESCRIPTION,
        isDeferred: false,
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', maxLength: 40, description: NAME_DESCRIPTION },
            text: { type: 'string', maxLength: 200, description: 'The ruling in one sentence.' },
          },
          required: ['name', 'text'],
          additionalProperties: false,
        },
      });
      await commandRegister(st, $);
      await paneSync(st, $, 'session.start');
      const s = switchRead(await read($, SWITCH));
      st.isOn = s.isOn;
      if (st.options.statusLine) $.ui.status(statusEntry(s));
      await writeStateFile(st, $, s);
      tickerSync(st, $);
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
      await heldSettle(st, $);
      const law = await lawText(st, $);
      const now = await $.clock.now();
      const isUser = isUserOrigin(e.origin.kind) && e.isMeta !== true;
      // Typed over a running turn (turnId set), the prompt may still be pulled back: its effect on the switch waits.
      const isQueued = isUser && e.turnId !== undefined;
      if (isQueued) {
        if (st.held !== undefined) await change(st, $, (s) => ({ next: promptSwitch(s, { text: st.held!.text, isUser: true, now: st.held!.at }, st.options.patterns) }));
        st.held = { text: e.text, at: now };
      }
      const prompt = { text: e.text, isUser: isUser && !isQueued, now };
      const lawFound = lawLookNeeded(promptSwitch(switchRead(await read($, SWITCH)), prompt, st.options.patterns)) && await lawInContext(st, $, law, 'prompt.submit');
      const sticky = stickyRead(await read($, STICKY));
      const out = await change(st, $, (s) => promptContext(s, prompt, st.options.patterns, law, lawFound, sticky, rulingsKnown(st)));
      if (st.options.stateFile !== '' && st.fileSession !== (await $.session.id())) await writeStateFile(st, $, out.next);
      if (out.context.length > 0) return next({ ...e, context: [...(e.context ?? []), ...out.context] });
    } catch (error) {
      fault(st, $, 'error', 'prompt-failed', 'prompt.submit', error, `god-speed: reading the prompt failed, god speed is unchanged: ${message(error)}`);
    }
    return next(e);
  }).catch(($, e, next) => next(e));

  on('command.run', { command: COMMAND }, async ($, e) => {
    const now = await $.clock.now();
    const out = await change(st, $, (s) => commandRun(s, e.args, isUserOrigin(e.origin.kind), now, st.isHeld));
    return { text: out.text, isTextDisplayOnly: true };
  }).catch(() => ({ text: 'god-speed: the command failed; god speed is unchanged.', isTextDisplayOnly: true }));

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

  // A sub-agent is never shown the tool; tool.run refuses one that calls it anyway.
  on('tool.offer', { tool: TOOL_LISTED }, ($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)))
    .catch(($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)));

  on('tool.run', { tool: TOOL_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const status: unknown = e.status, reason: unknown = e.reason;
    let answer: { deny: string } | { text: string } = { deny: 'god-speed: no answer' };
    await change(st, $, (s) => {
      const out = toolLift(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), status, reason, now });
      answer = out;
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return { deny: settled.deny };
    return { result: settled.text, content: [{ type: 'text', text: settled.text }] };
  }).catch(() => ({ deny: 'god-speed: ending failed; god speed may still be on. Tell the user.' }));

  // The ruling tool: shown to the main chat while god speed is on; tool.run refuses everyone else.
  on('tool.offer', { tool: RULING_ADD_LISTED }, async ($, e, next) => (e.agentId === undefined && switchRead(await read($, SWITCH)).isOn ? next(e) : { isOffered: false }))
    .catch(($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)));

  on('tool.run', { tool: RULING_ADD_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const isOn = switchRead(await read($, SWITCH)).isOn;
    const input = e as unknown as { name?: unknown; text?: unknown };
    const out = await rulingsChange(st, $, (log) => rulingAdd(log, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), isOn, name: input.name, text: input.text, now }));
    if (out === null) return { deny: 'god-speed: no answer' };
    if ('deny' in out) return { deny: out.deny };
    return { result: out.text, content: [{ type: 'text', text: out.text }] };
  }).catch(() => ({ deny: 'god-speed: logging the ruling failed; the log is unchanged. Put the ruling in your report.' }));

  // The sticky tools: never shown to a sub-agent; shown to the main chat while god speed is on or items wait.
  on('tool.offer', { tool: STICKY_ADD_LISTED }, async ($, e, next) => (e.agentId === undefined && await stickyIsOffered($) ? next(e) : { isOffered: false }))
    .catch(($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)));
  on('tool.offer', { tool: STICKY_REMOVE_LISTED }, async ($, e, next) => (e.agentId === undefined && await stickyIsOffered($) ? next(e) : { isOffered: false }))
    .catch(($, e, next) => (e.agentId !== undefined ? { isOffered: false } : next(e)));

  on('tool.run', { tool: STICKY_ADD_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const isOn = switchRead(await read($, SWITCH)).isOn;
    const input = e as unknown as { kind?: unknown; text?: unknown; ruling?: unknown; name?: unknown };
    let answer: { deny: string } | { text: string } = { deny: 'god-speed: no answer' };
    let pinned: GodSpeedStickyItem | undefined;
    await stickyChange(st, $, (s) => {
      const out = stickyAdd(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), isOn, kind: input.kind, text: input.text, ruling: input.ruling, name: input.name, now });
      answer = out;
      pinned = 'deny' in out ? undefined : out.next.items[out.next.items.length - 1];
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return { deny: settled.deny };
    const text = settled.text + await stickyRulingLog(st, $, pinned as GodSpeedStickyItem | undefined, field(input.name), now);
    return { result: text, content: [{ type: 'text', text }] };
  }).catch(() => ({ deny: 'god-speed: pinning failed; the sticky is unchanged. Put the question in your report.' }));

  on('tool.run', { tool: STICKY_REMOVE_LISTED }, async ($, e) => {
    const now = await $.clock.now();
    const input = e as unknown as { id?: unknown; outcome?: unknown; verdict?: unknown };
    let answer: { deny: string } | { text: string } = { deny: 'god-speed: no answer' };
    let removed: GodSpeedStickyItem | undefined;
    await stickyChange(st, $, (s) => {
      const out = stickyRemove(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), id: input.id, outcome: input.outcome, verdict: input.verdict });
      answer = out;
      removed = 'deny' in out ? undefined : s.items.find((item) => item.id === input.id);
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return { deny: settled.deny };
    const text = settled.text + await stickyRulingAnswer(st, $, removed as GodSpeedStickyItem | undefined, input, now);
    return { result: text, content: [{ type: 'text', text }] };
  }).catch(() => ({ deny: 'god-speed: taking the item off failed; the sticky is unchanged.' }));

  // A Skill call naming the law loads nothing: off, only the user turns it on; on, the law is already here.
  // Every other main-chat tool result carries a line owed mid-turn.
  on('tool.call', async ($, e, next) => {
    if (e.tool === 'Skill' && skillNamesGodSpeed(e.skill)) return { deny: skillRefusal(switchRead(await read($, SWITCH))) };
    const result = await next(e);
    if (e.agentId !== undefined || e.tool === TOOL_LISTED || result.deny !== undefined || result.isError === true) return result;
    try {
      const before = switchRead(await read($, SWITCH));
      if (!lineOwed(before)) return result;
      const law = await lawText(st, $);
      const lawFound = lawLookNeeded(before) && await lawInContext(st, $, law, 'tool.call');
      const sticky = stickyRead(await read($, STICKY));
      const { lines } = await change(st, $, (s) => owedLines(s, law, s.hasLaw ?? lawFound, sticky, rulingsKnown(st)));
      if (lines.length > 0) return { ...result, context: [...(result.context ?? []), ...lines] };
    } catch (error) {
      fault(st, $, 'warning', 'owed-line-failed', 'tool.call', error, `god-speed: adding the owed line to the tool result failed: ${message(error)}`);
    }
    return result;
  }).catch(($, e, next) => (!next.called && e.tool === 'Skill' && skillNamesGodSpeed(e.skill) ? { deny: skillRefusal(OFF) } : next(e)));

  // A compaction is seen by the start it ends in, whoever performed it: a plugin above that answers session.compact
  // with its own messages never calls on, so session.compact would miss it. A sub-agent's names its agent_id.
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'compact' && e.agent_id === undefined) {
      try { await change(st, $, (s) => ({ next: switchCompacted(s) })); }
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

  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined) { st.isWorking = false; tickerSync(st, $); }
    return next(e);
  });

  on('session.end', async ($, e, next) => {
    st.timer?.cancel();
    st.timer = undefined;
    st.isWorking = false;
    if (st.options.stateFile !== '') await writeStateFile(st, $, { ...OFF, since: await $.clock.now() });
    st.fileSession = undefined;
    await st.logWork;
    if (st.log !== undefined) await flushQueue($, st.log.queue);
    st.log = undefined;
    return next(e);
  });

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e);
    const s = switchRead(await read($, SWITCH));
    const layout = bandLayout(s, { columns: e.props.bodyColumns, now: await $.clock.now(), frame: await read($, FRAME), isWorking: e.props.isWorking, motion: st.options.motion, mode: st.options.band, sticky: stickyRead(await read($, STICKY)).items.length, rulings: rulingsKnown(st).rulings.length === 0 ? '' : rulingsCountText(rulingsKnown(st)) });
    if (layout === null) return next(e);
    const { Box, Button, Text } = $.ui.resolve(e);
    const gap = e.props.maxRows >= 2 ? 1 : 0;
    if (layout.kind === 'off') {
      return (
        <Box marginTop={gap} paddingLeft={layout.indent}>
          <Button key="god-speed-on" plain onPress={() => bandPress(st, $, 'on')}>
            <Text dimColor wrap="truncate">{layout.text}</Text>
          </Button>
        </Box>
      );
    }
    const fill = st.options.color, ink = inkOn(fill);
    const tone = { strong: { bold: true, color: fill }, plain: { color: fill }, quiet: { color: fill, dimColor: true, italic: true }, sep: { dimColor: true }, success: { bold: true, color: 'success' }, error: { bold: true, color: 'error' } } as const;
    const pill = [
      <Text key="trail" color={fill} wrap="truncate">{layout.kind === 'outcome' ? layout.trail.replace(/^ /, '') : layout.trail}</Text>,
      ...layout.title.map((piece, i) => <Text key={`t${i}`} bold color={piece.lit ? fill : ink} backgroundColor={piece.lit ? ink : fill} wrap="truncate">{piece.text}</Text>),
      layout.cap ? <Text key="cap" color={fill}>{CAP}</Text> : null,
      ...layout.facts.map((piece, i) => <Text key={`f${i}`} {...tone[piece.tone]} wrap="truncate">{piece.text}</Text>),
    ];
    // The model's outcome: the pill, pressed like the off row to turn god speed on again. A plain button draws one cell
    // before its content, so the trail gives one up and the pill sits where it does while on.
    if (layout.kind === 'outcome') {
      return (
        <Box marginTop={gap}>
          <Button key="god-speed-on" plain onPress={() => bandPress(st, $, 'on')}>
            <Box flexDirection="row">{pill}</Box>
          </Button>
        </Box>
      );
    }
    return (
      <Box flexDirection="row" marginTop={gap}>
        {pill}
        {layout.lift ? <Text key="lift-gap">{'  '}</Text> : null}
        {layout.lift ? <Button key="god-speed-lift" label={LIFT_LABEL} onPress={() => bandPress(st, $, 'off')} /> : null}
      </Box>
    );
  });

  // The Sticky pane: "Needs you", one block per item, newest last, above "Rulings", newest first and cut to the width.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e);
    const sticky = stickyRead(await read($, STICKY));
    const log = rulingsKnown(st), path = st.rulings?.path ?? '';
    if (sticky.items.length === 0 && log.rulings.length === 0) return <Box><Text dimColor>Nothing on the sticky.</Text></Box>;
    const layout = paneLayout(sticky, log, { columns: e.props.bodyColumns, rows: e.props.scroll.bodyRows, path });
    return (
      <Box flexDirection="column">
        <Text bold>Needs you</Text>
        {sticky.items.length === 0 ? <Text dimColor>Nothing waits on you.</Text> : sticky.items.map((item, i) => (
          <Box key={`s${item.id}`} flexDirection="column" marginTop={i === 0 ? 0 : 1}>
            <Text bold>{stickyHeading(item)}</Text>
            <Text>{item.text}</Text>
            {item.ruling === undefined ? null : <Text dimColor>{item.ruling}</Text>}
          </Box>
        ))}
        {layout.rulings.length === 0 ? null : (
          <Box flexDirection="column" marginTop={1}>
            <Text bold>Rulings</Text>
            {layout.rulings.map((row) => (
              <Box key={row.key} flexDirection="column">
                <Text wrap="truncate" dimColor={row.state !== 'live'} strikethrough={row.state === 'flipped'}>{row.head}</Text>
                <Text wrap="truncate" dimColor>{row.text}</Text>
              </Box>
            ))}
            {layout.older > 0 ? <Text dimColor>{paneOlderText(layout.older, path)}</Text> : null}
          </Box>
        )}
      </Box>
    );
  });
};
