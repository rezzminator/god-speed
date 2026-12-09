import { atom, read, update } from 'claude-code';
import type { EngineInterface, Register, Timer } from 'claude-code';
import { bandLayout, LIFT_LABEL } from '../src/band';
import { inkOn } from '../src/color';
import { COMMAND_SPEC, commandHolder } from '../src/command';
import { lawBody, lawLookNeeded, lawNeedle, lineOwed, messagesHoldText, owedLines, promptContext, promptSwitch, skillNamesGodSpeed, skillRefusal } from '../src/context';
import { resolveOptions, type Options } from '../src/options';
import { skillListingWithout } from '../src/skill-listing';
import { levelRow, onScreen, pluginLogDir, PluginLogQueue, type FlushResult, type PluginLogIo, type PluginLogLevel } from '../src/plugin-log';
import { stateFileLine, stateFilePath } from '../src/state-file';
import { commandRun, OFF, statusEntry, switchCompacted, switchOff, switchOn, switchRead, toastText, toolLift, type GodSpeed } from '../src/switch';
import { VERSION } from '../src/version';

// Thin adapter: every decision lives in src/. The switch is one $.state value kept with the transcript, so a resume
// and a compaction bring it back and a new session or /clear starts off. Only the user's typed prompt, the user's
// /god-speed and the user's press on the band turn it on; the model's one tool turns it off.

const TOOL = 'god_speed_off';
const TOOL_LISTED = 'mcp__god-speed__god_speed_off';
const COMMAND = COMMAND_SPEC.name;
/** The sweep's frame interval while a turn runs under god speed, and the band's refresh otherwise (its minutes). */
const FAST_MS = 150;
const SLOW_MS = 30_000;

const SWITCH = atom({ plugin: 'god-speed', key: 'switch' } as const, OFF);
const FRAME = atom({ plugin: 'god-speed', key: 'frame' } as const, 0);

const TOOL_DESCRIPTION = 'Call when the user lifts god speed in words ("stop god speed", "ask me from now on"), or when the prompt that turned it on only quoted or asked about the phrase. Not for a finished request (god speed covers every later request) nor a blocker (report it and stay on); it never turns god speed on. Main chat only: a sub-agent is refused. Example: {"reason": "user said: stop god speed, ask me from now on"}. Answers one line: god speed is off, ask at forks again; when already off it says so and changes nothing; a refusal comes back as an error.';

type Log = { queue: PluginLogQueue; session?: string };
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
};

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
  plog(st, $, 'info', after.isOn ? 'on' : 'off', toastText(after), 'publish', { by: after.by, reason: after.reason });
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
        inputSchema: { type: 'object', properties: { reason: { type: 'string', maxLength: 200, description: 'What the user said, or why the phrase was no order.' } }, required: ['reason'], additionalProperties: false },
      });
      await commandRegister(st, $);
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
      const law = await lawText(st, $);
      const now = await $.clock.now();
      const isUser = isUserOrigin(e.origin.kind) && e.isMeta !== true;
      const prompt = { text: e.text, isUser, now };
      const lawFound = lawLookNeeded(promptSwitch(switchRead(await read($, SWITCH)), prompt, st.options.patterns)) && await lawInContext(st, $, law, 'prompt.submit');
      const out = await change(st, $, (s) => promptContext(s, prompt, st.options.patterns, law, lawFound));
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
    const reason: unknown = e.reason;
    let answer: { deny: string } | { text: string } = { deny: 'god-speed: no answer' };
    await change(st, $, (s) => {
      const out = toolLift(s, { ...(e.agentId === undefined ? {} : { agentId: e.agentId }), reason, now });
      answer = out;
      return { next: 'deny' in out ? s : out.next };
    });
    const settled = answer as { deny: string } | { text: string };
    if ('deny' in settled) return { deny: settled.deny };
    return { result: settled.text, content: [{ type: 'text', text: settled.text }] };
  }).catch(() => ({ deny: 'god-speed: lifting failed; god speed may still be on. Tell the user.' }));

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
      const { lines } = await change(st, $, (s) => owedLines(s, law, s.hasLaw ?? lawFound));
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
    return next(e);
  }).catch(($, e, next) => next(e));

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) { st.isWorking = true; tickerSync(st, $); }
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
    const layout = bandLayout(s, { columns: e.props.bodyColumns, now: await $.clock.now(), frame: await read($, FRAME), isWorking: e.props.isWorking, motion: st.options.motion, mode: st.options.band });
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
    const tone = { strong: { bold: true, color: fill }, plain: { color: fill }, quiet: { color: fill, dimColor: true, italic: true }, sep: { dimColor: true } } as const;
    return (
      <Box flexDirection="row" marginTop={gap}>
        <Text key="trail" color={fill} wrap="truncate">{layout.trail}</Text>
        {layout.title.map((piece, i) => <Text key={`t${i}`} bold color={piece.lit ? fill : ink} backgroundColor={piece.lit ? ink : fill} wrap="truncate">{piece.text}</Text>)}
        {layout.cap ? <Text key="cap" color={fill}>▌</Text> : null}
        {layout.facts.map((piece, i) => <Text key={`f${i}`} {...tone[piece.tone]} wrap="truncate">{piece.text}</Text>)}
        {layout.lift ? <Text key="lift-gap">{'  '}</Text> : null}
        {layout.lift ? <Button key="god-speed-lift" label={LIFT_LABEL} onPress={() => bandPress(st, $, 'off')} /> : null}
      </Box>
    );
  });
};
