import type { CommandInfo, On } from 'claude-code';
import { describe, expect, mock, type Engine } from 'claude-code/testing';
import { test } from './untimed';
import { refuseStray } from './lines';

// Run with `claude plugin test plugins/god-speed`: `on` here sits beneath the plugin and stands for the engine.

const T0 = 1_800_000_000_000;
const TOOL = 'mcp__god-speed__god_speed_off';
/** The characters every main chat carries for one tool: name, description and inputSchema JSON together. */
const TOOL_BUDGET = 900;
const BOARD = '/home-test/.local/state/god-speed/board.sess-1.md';
const BOARD_LINE = `The board is ${BOARD}, not there yet: write it before your first edit and rewrite the whole file at each real change of state; the user watches it beside the chat; your file tools on it ask no permission, a shell command on it stops on one while the user is away.`;
const BOARD_AGAIN = `The board is ${BOARD}, as last written: read it, then keep it true, rewriting the whole file at each real change of state; your file tools on it ask no permission, a shell command on it stops on one while the user is away.`;
const REMIND = `god-speed: write the board ${BOARD} now: the goal, where the work stands, what comes next.`;
const PANE = { plugin: 'god-speed', component: 'Pane', requestId: 'board', surface: 'terminal', props: { title: 'Board', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const;
/** The law's first line over 80 characters is what the context is searched for. */
const NEEDLE = 'Decide every fork yourself and carry the work to done; report what you decided and why, once, at the end.';
const LAW_FILE = `---\nname: god-speed\ndescription: test law\n---\n\n# The law\n\n${NEEDLE}\n`;
const LAW = `# The law\n\n${NEEDLE}`;
const SUMMARY = [{ role: 'user', content: [{ type: 'text', text: 'This session is being continued from a previous conversation.' }] }];
const FRAMING = (how: string) => `God speed is on: the user turned it on ${how}. Its law follows and binds until god speed ends; do not load the god-speed skill.`;
const STATE_FILE = '/home-test/.local/state/god-speed/state.sess-1.json';
const BAND = { plugin: 'god-speed', component: 'AbovePrompt', requestId: 'band', surface: 'terminal' } as const;
const bandProps = (bodyColumns: number, isWorking = false) => ({ hasSurvey: false, isCollapsed: false, isWorking, maxRows: 3, bodyColumns, scroll: { offset: 0, bodyRows: 3 }, view: {} });

const TRANSCRIPT = '/t/chat.jsonl';
const queueRecord = (operation: string, at: number, content: string) => JSON.stringify({ type: 'queue-operation', operation, timestamp: new Date(at).toISOString(), content });
const DESCRIPTION = 'Turn god speed on or off for this chat, or show it';
const HELD_LINE = "The standalone god-speed skill is installed too: this plugin answers /god-speed in its place and keeps it out of the model's skill list.\nTyped mid-turn, /god-speed waits for the turn to end; the band's lift works at once. Remove that skill's folder to make /god-speed immediate.";
const USER_SKILL: CommandInfo = { name: 'god-speed', description: 'Full autonomy, never stops to ask', source: 'user' };
const LISTING = ['The following skills are available for use with the Skill tool:', '', '- greet: Greets.', '- god-speed: Full autonomy, never stops to ask.', '- docs-kit:pdf: Reads PDFs.'].join('\n');

/** `held`: the commands $.command.list() names when /god-speed is refused, as by a holder of that name. */
/** `api`: what `$.session.messages({ as: "api" })` answers, a `{ deny }` refusing it; `looks` counts the reads. */
function world(on: On, env: Record<string, string> = {}, held?: readonly CommandInfo[]) {
  const api: { answer: unknown } = { answer: SUMMARY };
  let looks = 0;
  on('session.messages', async () => { looks += 1; const a = api.answer as { deny?: string }; return (Array.isArray(a) ? { value: a } : { deny: a.deny }) as never; });
  mock.env(on, { HOME: '/home-test', ...env });
  const clock = mock.clock(on, { now: T0 });
  const files = new Map<string, string>();
  const reads: string[] = [], readAll: string[] = [];
  const toasts: string[] = [];
  const width = { isNarrow: false };
  const statuses: (string | undefined)[] = [];
  const tools: string[] = [];
  const specs: { name: string; description: string; inputSchema: unknown }[] = [];
  const prompts: { text: string; context: readonly string[] | undefined }[] = [];
  // Files written, or set by a test, read back with a version a conditional write must match; any other read is the law.
  const versions = new Map<string, number>();
  const version = (path: string): number => versions.get(path) ?? (files.has(path) ? 1 : 0);
  // What stands at a path beyond its text: its size, a link, a folder, a read that fails; `mtimes`: when each was written.
  const odd = new Map<string, { kind?: string; size?: number; isLink?: boolean; deny?: string }>();
  const mtimes = new Map<string, number>();
  on('fs.read', async (_$, e) => { readAll.push(e.path); if (odd.get(e.path)?.deny !== undefined) return { deny: odd.get(e.path)!.deny } as never; if (files.has(e.path)) return { value: files.get(e.path) } as never; reads.push(e.path); return { value: LAW_FILE } as never; });
  on('fs.write', async (_$, e) => {
    if (e.ifVersion !== undefined && e.ifVersion !== version(e.path)) return { value: { isSet: false, version: version(e.path) } } as never;
    files.set(e.path, e.text);
    versions.set(e.path, version(e.path) + 1);
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: version(e.path) } } as never;
  });
  on('fs.exists', async (_$, e) => ({ value: files.has(e.path) }) as never);
  on('fs.stat', async (_$, e) => { if (!files.has(e.path)) throw new Error('ENOENT'); return { value: { kind: 'file', size: files.get(e.path)!.length, mtimeMs: mtimes.get(e.path) ?? 0, isLink: false, version: version(e.path), ...odd.get(e.path) } } as never; });
  /** Writes a file as a tool, a shell or an editor does: past the plugin, now. */
  const put = async (path: string, text: string): Promise<void> => { files.set(path, text); versions.set(path, version(path) + 1); mtimes.set(path, clock.now()); };
  const rows: { level: string; event: string; detail?: unknown }[] = [];
  on('process.run', async (_$, e) => {
    const argv = e.argv as string[];
    if (argv[3] === 'plugin-log') for (let at = 11; at < argv.length; at += 2) { const r = JSON.parse(argv[at]!); rows.push({ level: r.level, event: r.event, ...(r.detail === undefined ? {} : { detail: r.detail }) }); }
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } as never;
  });
  // `isNameless`: the session id cannot be read, so nothing kept per session can.
  // `isUnbound`: Claude Code has no session bound, as at a start not yet mounted or a chat leaving.
  const session = { id: 'sess-1', isNameless: false, isUnbound: false, isRefusing: false };
  const unbound = { deny: 'no session is bound in this process' };
  on('session.id', async () => (session.isNameless ? { deny: 'no session' } : { value: session.id }) as never);
  on('session.root', async () => ({ value: '/w' }) as never);
  on('session.info', async () => ({ value: { transcriptPath: TRANSCRIPT } }) as never);
  on('ui.toast', async (_$, e) => { toasts.push(e.text ?? ''); return { value: undefined } as never; });
  const notified: string[] = [];
  on('ui.notify', async (_$, e) => { notified.push(`${e.title}: ${e.text}`); return { value: { isSent: true, channel: 'terminal_bell' } } as never; });
  on('ui.status', async (_$, e) => { statuses.push(e.text); return { value: undefined } as never; });
  const screen: string[] = [];
  const registered: string[] = [];
  const invalidated: string[] = [];
  // The panes up, and each open and close in order.
  const panes = new Set<string>();
  // The next look at the panes answers only once this settles.
  const hold: { panes?: Promise<void> | undefined } = {};
  const paneLog: string[] = [];
  on('ui.panes', async () => {
    const held = hold.panes;
    hold.panes = undefined;
    await held;
    return { value: [...panes].map((id) => ({ id, title: 'Board', isShown: true, isFocused: false, isPlaced: !width.isNarrow })) } as never;
  });
  on('ui.open', async (_$, e) => { panes.add(e.id); paneLog.push(`open ${e.id} ${e.title ?? ''}`); return { value: width.isNarrow ? { isPlaced: false, reason: 'unasked below 144 columns' } : { isPlaced: true } } as never; });
  on('ui.close', async (_$, e) => { panes.delete(e.id); paneLog.push(`close ${e.id} ${e.origin.kind}`); return { value: undefined } as never; });
  on('ui.invalidate', async (_$, e) => { invalidated.push(e.event); return { value: undefined } as never; });
  on('ui.log', async (_$, e) => { if (e.to !== 'debug') screen.push(e.text); return { value: undefined } as never; });
  on('tool.register', async (_$, e) => { if (session.isUnbound) return unbound as never; if (session.isRefusing) return { deny: 'tool name taken' } as never; tools.push(e.name); specs.push(e); return { value: { tool: `mcp__god-speed__${e.name}` } } as never; });
  on('command.register', async (_$, e) => {
    if (session.isUnbound) return unbound as never;
    registered.push(e.name);
    if (held !== undefined) return { deny: `"/${e.name}" refused: it is the user's /${e.name}` } as never;
    return { value: { command: e.name } } as never;
  });
  on('command.list', async () => (session.isUnbound ? unbound : { value: [...(held ?? [])] }) as never);
  on('command.describe', async (_$, e) => ({ description: e.description, ...(e.argumentHint === undefined ? {} : { argumentHint: e.argumentHint }), isHidden: e.isHidden }));
  on('prompt.attachment', async (_$, e) => ({ text: e.text }));
  on('session.start', async (_$, e) => ({ cwd: e.cwd }));
  on('session.end', async (_$, e) => ({ sessionId: e.sessionId }));
  on('prompt.submit', async (_$, e) => { prompts.push({ text: e.text, context: e.context }); return { text: e.text, ...(e.context === undefined ? {} : { context: e.context }) }; });
  // A tool's own result that names the phrase: text in a result never turns god speed on.
  // `tool.answer`: what the tool itself answers, an errored result's too.
  const tool: { answer: Record<string, unknown> } = { answer: { result: 'output: god speed' } };
  on('tool.call', async () => ({ ...tool.answer }) as never);
  // The verdict beneath: what Claude Code's own mode, rules and hooks decided.
  const verdict: { answer: Record<string, unknown> } = { answer: { decision: 'allow' } };
  on('tool.check', async () => ({ ...verdict.answer }) as never);
  on('classic.FileChanged', async () => ({}));
  on('tool.offer', async () => ({ isOffered: true }));
  on('classic.SessionStart', async () => ({}));
  on('turn.start', async (_$, e) => ({ turnId: e.turnId }));
  on('turn.complete', async () => ({ text: '' }));
  return { notified, clock, files, reads, toasts, statuses, tools, specs, prompts, screen, registered, rows, invalidated, api, looks: () => looks, panes, hold, paneLog, width, session, readAll, put, odd, verdict, tool };
}

type World = ReturnType<typeof world>;
/** The user's own close of the pane. The kit raises none of a person's: the switch reads back as the plugin stores one, until it stores another. */
function personCloses(on: On, w: World): { close: () => Promise<void> } {
  let closedAt: number | null = null;
  on('state.get', async (_$, e, next) => {
    const got = await next(e) as { value: { value?: { isOn: boolean } } };
    return (e.key === 'switch' && closedAt !== null && got.value.value !== undefined ? { value: { ...got.value, value: { ...got.value.value, paneClosedAt: closedAt } } } : got) as never;
  });
  on('state.set', async (_$, e, next) => { if (e.key === 'switch' && (e.value as { paneClosedAt: number | null }).paneClosedAt === null) closedAt = null; return next(e); });
  return { close: async () => { closedAt = w.clock.now(); w.panes.delete('board'); w.paneLog.push('close board person'); } };
}

async function start($: Engine): Promise<void> {
  await $.session.start({ cwd: '/w', surface: 'terminal', isInteractive: true });
}

async function say($: Engine, text: string, kind: 'composer' | 'bridge' | 'sdk' | 'task-notification' | 'scheduled-trigger' | 'peer' | 'peer-send-message' = 'composer', isMeta = false) {
  return $.prompt.submit({ text, wait: false, origin: { kind } as never, ...(isMeta ? { isMeta: true as const } : {}) });
}

async function command($: Engine, args: string, kind: 'composer' | 'plugin' | 'sdk' = 'composer') {
  return $.command.run({ command: 'god-speed', args, origin: (kind === 'plugin' ? { kind, name: 'other' } : { kind }) as never, presentation: { isFullscreen: false, columns: 80 } as never });
}

/** The band's Text and Button nodes in order: a Text's string and props, a labelled Button's `[label]`. */
async function bandNodes($: Engine, columns = 120, isWorking = false): Promise<{ text: string; props: Record<string, unknown> }[]> {
  const ui = await $.ui.mount({ ...BAND, props: bandProps(columns, isWorking) as never });
  const nodes = nodesOf(await ui.drawn());
  await ui.unmount();
  return nodes;
}

/** A drawn tree's Text and Button nodes in order: a Text's string and props, a labelled Button's `[label]`. */
function nodesOf(tree: unknown): { text: string; props: Record<string, unknown> }[] {
  const nodes: { text: string; props: Record<string, unknown> }[] = [];
  // Each Text becomes its string; a labelled button with no children of its own becomes `[label]`.
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    const el = node as { type?: string; props?: Record<string, unknown> & { label?: string }; children?: unknown[] };
    const children = el.children ?? [];
    refuseStray(node);
    if (el.type === 'Text') nodes.push({ text: children.filter((c) => typeof c === 'string').join(''), props: el.props ?? {} });
    else if (el.type === 'Button' && children.length === 0) nodes.push({ text: `[${el.props?.label ?? ''}]`, props: {} });
    for (const child of children) walk(child);
  };
  walk(tree);
  return nodes;
}

/** The pane as it draws now: `md:` before a Markdown's text, a Text's string as it is. */
async function pane($: Engine, placement: 'dock' | 'inline' = 'dock'): Promise<string[]> {
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, placement } } as never);
  const tree = await ui.drawn();
  await ui.unmount();
  const found: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return;
    const el = node as { type?: string; props?: { text?: string }; children?: unknown[] };
    if (el.type === 'Markdown') found.push(`md:${el.props?.text}`);
    if (el.type === 'Text') found.push((el.children ?? []).join(''));
    else (el.children ?? []).forEach(walk);
  };
  walk(tree);
  return found;
}

/** A tool call that writes `text` at the board, by whatever tool. */
async function writes($: Engine, w: World, text: string, agentId?: string): Promise<readonly string[] | undefined> {
  await w.put(BOARD, text);
  const result = await $.tool.call({ tool: 'Bash', command: 'x', ...(agentId === undefined ? {} : { agentId }) } as never) as { context?: string[] };
  return result.context;
}

async function offered($: Engine, tool: string, agentId?: string): Promise<boolean> {
  const out = await $.tool.offer({ tool, provider: { kind: 'plugin', name: 'god-speed' } as never, for: 'list', ...(agentId === undefined ? {} : { agentId }) });
  return out.isOffered;
}

async function band($: Engine, columns = 120, isWorking = false): Promise<string[]> {
  return (await bandNodes($, columns, isWorking)).map((n) => n.text);
}

/** Presses one of the band's buttons on a freshly drawn band, as the user's click does. */
async function press($: Engine, key: 'god-speed-on' | 'god-speed-lift'): Promise<void> {
  const ui = await $.ui.mount({ ...BAND, props: bandProps(120) as never });
  await ui.drawn();
  await $.ui.press({ plugin: 'god-speed', key });
  await ui.unmount();
}

async function end($: Engine): Promise<void> {
  await $.session.end({ sessionId: 'sess-1', reason: 'other' } as never);
}

async function describeCommand($: Engine, description: string, provider: string) {
  return $.command.describe({ command: 'god-speed', description, isHidden: false, immediate: provider === 'god-speed', provider: { plugin: provider, tier: 'user' } as never });
}

async function lastContext(w: World): Promise<readonly string[] | undefined> {
  return w.prompts[w.prompts.length - 1]?.context;
}

describe('god speed', () => {
  test('starts off: no band, no status entry and the off state file', async ($, on) => {
    const w = world(on);
    await start($);
    expect(await band($)).toEqual([]);
    expect(w.statuses).toEqual([]);
    expect(w.files.get(STATE_FILE)).toBe('{"version":1,"state":"off","since":null,"by":null,"status":null,"reason":null}\n');
    expect(w.tools).toEqual(['god_speed_off', 'god_speed_need']);
    const sizes = w.specs.map((t) => t.name.length + t.description.length + JSON.stringify(t.inputSchema).length);
    expect({ sizes, over: sizes.filter((size) => size > TOOL_BUDGET).length }).toEqual({ sizes, over: 0 });
    await start($);
    expect(w.registered).toEqual(['god-speed', 'god-speed']);
    expect(w.invalidated).toEqual([]);
  });

  test('a /god-speed another owner holds: a clean start, one info row naming the holder, the status entry and the state file', async ($, on) => {
    const w = world(on, { GOD_SPEED_STATUS_LINE: '1' }, [{ name: 'other', description: 'x', source: 'builtin' }, USER_SKILL]);
    await start($);
    expect(await band($)).toEqual([]);
    expect(w.statuses).toEqual(['○ god speed off']);
    expect(w.files.get(STATE_FILE)).toBe('{"version":1,"state":"off","since":null,"by":null,"status":null,"reason":null}\n');
    await start($);
    await end($);
    expect(w.registered).toEqual(['god-speed', 'god-speed']);
    expect(w.invalidated).toEqual(['command.describe']);
    expect(w.screen).toEqual([]);
    const held = { level: 'info', event: 'command-name-held', detail: { source: 'user' } }, started = { level: 'info', event: 'started', detail: { isOn: false, hasBoard: false, band: 'on', isHeld: true } };
    expect(w.rows).toEqual([held, started, held, started, { level: 'info', event: 'ended', detail: { reason: 'other', isOn: false, hasBoard: false } }]);
  });

  test('a start with no session bound registers nothing and says so once, and the next prompt registers the tools and the command', async ($, on) => {
    const w = world(on);
    w.session.isUnbound = true;
    await start($);
    expect([w.tools, w.registered, w.screen]).toEqual([[], [], []]);
    w.session.isUnbound = false;
    await say($, 'hello');
    await say($, 'again');
    expect(w.tools).toEqual(['god_speed_off', 'god_speed_need']);
    expect(w.registered).toEqual(['god-speed']);
    await end($);
    expect(w.rows.map((r) => [r.level, r.event])).toEqual([['info', 'session-unbound'], ['info', 'started'], ['info', 'ended']]);
  });

  test('a registration that fails at the next prompt is its own fault, and the prompt is still read', async ($, on) => {
    const w = world(on);
    w.session.isUnbound = true;
    await start($);
    w.session.isUnbound = false;
    w.session.isRefusing = true;
    await say($, 'god speed');
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you']);
    await end($);
    expect(w.rows.filter((r) => r.level === 'error').map((r) => r.event)).toEqual(['registration-failed']);
  });

  test('a register failure no other owner explains is an error on screen, and the start still completes', async ($, on) => {
    const w = world(on, { GOD_SPEED_STATUS_LINE: '1' }, [{ name: 'god-speed', description: DESCRIPTION, source: 'plugin', plugin: 'god-speed' }]);
    await start($);
    await end($);
    const text = 'god-speed: registering /god-speed failed, it may not run: god-speed: $.command.register: "/god-speed" refused: it is the user\'s /god-speed';
    expect(w.screen).toEqual([text]);
    expect(w.rows.map((r) => [r.level, r.event])).toEqual([['error', 'command-register-failed'], ['info', 'started'], ['info', 'ended']]);
    expect(w.statuses).toEqual(['○ god speed off']);
  });

  test("while held, the menu shows the plugin's line and /god-speed status says so; a non-user on stays off", async ($, on) => {
    world(on, {}, [{ name: 'god-speed', description: 'Another plugin', source: 'plugin', plugin: 'acme' }]);
    await start($);
    expect(await describeCommand($, 'Another plugin', 'acme')).toEqual({ description: DESCRIPTION, argumentHint: '[on|off|status|board]', isHidden: false });
    expect((await command($, 'on', 'plugin')).text).toBe('Only the user turns god speed on, by typing /god-speed on.');
    expect((await command($, 'status')).text).toBe(`God speed is off.\n${HELD_LINE}`);
  });

  test('not held, the describe hook changes nothing and status has no held line', async ($, on) => {
    world(on);
    await start($);
    expect(await describeCommand($, DESCRIPTION, 'god-speed')).toEqual({ description: DESCRIPTION, isHidden: false });
    expect((await command($, 'status')).text).toBe('God speed is off.');
  });

  test("the skill listing loses the standalone god-speed entry for the main chat and a sub-agent; other attachments pass", async ($, on) => {
    world(on);
    await start($);
    const without = LISTING.replace('- god-speed: Full autonomy, never stops to ask.\n', '');
    expect(await $.prompt.attachment({ type: 'skill_listing', text: LISTING, origin: { kind: 'engine' } } as never)).toEqual({ text: without });
    expect(await $.prompt.attachment({ type: 'skill_listing', text: LISTING, origin: { kind: 'engine' }, agentId: 'a1' } as never)).toEqual({ text: without });
    expect(await $.prompt.attachment({ type: 'todo_reminder', text: LISTING, origin: { kind: 'engine' } } as never)).toEqual({ text: LISTING });
  });

  test('the status entry, with its option on, follows the switch', async ($, on) => {
    const w = world(on, { GOD_SPEED_STATUS_LINE: '1' });
    await start($);
    await say($, 'fix the tests, godspeed');
    await command($, 'off');
    expect(w.statuses).toEqual(['○ god speed off', '⚡ god speed on', '○ god speed off']);
  });

  test("the user's typed phrase turns it on with the law once, then nothing", async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'fix the tests, godspeed');
    expect(await lastContext(w)).toEqual([FRAMING('with this prompt'), LAW, BOARD_LINE]);
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you']);
    expect(w.files.get(STATE_FILE)).toBe(`{"version":1,"state":"on","since":"${new Date(T0).toISOString()}","by":"prompt","status":null,"reason":null}\n`);
    await say($, 'and the docs');
    expect(await lastContext(w)).toBeUndefined();
    expect(w.looks()).toBe(0);
    expect(await band($, 120)).toEqual(['  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'on <1m', ' · ', '2 requests', ' · ', 'decides every fork, never asks', '  ', '[lift]']);
  });

  test('the bridge (Remote Control) user counts too', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed', 'bridge');
    expect(await lastContext(w)).toEqual([FRAMING('with this prompt'), LAW, BOARD_LINE]);
  });

  test('no prompt the user did not type turns it on', async ($, on) => {
    const w = world(on, { GOD_SPEED_PHRASES: '.*' });
    await start($);
    for (const kind of ['sdk', 'task-notification', 'scheduled-trigger', 'peer', 'peer-send-message'] as const) await say($, 'god speed', kind);
    await say($, 'god speed', 'composer', true);
    expect(w.prompts.map((p) => p.context)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    expect(await band($)).toEqual([]);
    expect(w.toasts).toEqual([]);
  });

  test('/god-speed on, off, the bare toggle and status, with no model turn', async ($, on) => {
    const w = world(on);
    await start($);
    expect(await command($, 'on')).toEqual({ text: 'God speed on: the model decides every fork alone until the work ends or you lift it.', isTextDisplayOnly: true });
    expect(await command($, 'status')).toEqual({ text: 'God speed is on: for <1m, 0 requests.', isTextDisplayOnly: true });
    expect(await command($, 'off')).toEqual({ text: 'God speed off: the model asks you at forks again.', isTextDisplayOnly: true });
    expect((await command($, '')).text).toBe('God speed on: the model decides every fork alone until the work ends or you lift it.');
    expect((await command($, '')).text).toBe('God speed off: the model asks you at forks again.');
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you', '○ God speed off, lifted by you', '⚡ God speed on, turned on by you', '○ God speed off, lifted by you']);
    expect(w.prompts).toEqual([]);
    await $.prompt.submit({ text: '/god-speed status', wait: false, origin: { kind: 'composer' }, command: { name: 'god-speed', args: 'status' } } as never);
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you', '○ God speed off, lifted by you', '⚡ God speed on, turned on by you', '○ God speed off, lifted by you']);
    expect(w.prompts.map((p) => p.context)).toEqual([undefined]);
    // Never told it was on, the model needs no line that it is off.
    await say($, 'next');
    expect(await lastContext(w)).toBeUndefined();
  });

  test('a command run not typed by the user cannot turn it on', async ($, on) => {
    world(on);
    await start($);
    for (const kind of ['plugin', 'sdk'] as const) {
      expect((await command($, 'on', kind)).text).toBe('Only the user turns god speed on, by typing /god-speed on.');
      expect((await command($, '', kind)).text).toBe('Only the user turns god speed on, by typing /god-speed on.');
    }
    expect((await command($, 'status')).text).toBe('God speed is off.');
  });

  test('the band: a press turns it on, the lift button turns it off', { options: { band: 'always' } }, async ($, on) => {
    const w = world(on);
    await start($);
    await press($, 'god-speed-on');
    expect(await band($, 60)).toEqual(['  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'on <1m', ' · ', '0 requests', '  ', '[lift]']);
    await say($, 'go');
    expect(await lastContext(w)).toEqual([FRAMING('from the band above the prompt'), LAW, BOARD_LINE]);
    await press($, 'god-speed-lift');
    await w.clock.advance(3 * 60_000);
    expect(await band($, 120)).toEqual(['○ god speed off · lifted by you 3m ago · type god speed or /god-speed on']);
  });

  test('the model ends it resolved from the main chat: the band keeps the outcome until the next prompt of the user', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    expect(await $.tool.run({ tool: TOOL, reason: 'no status' } as never)).toEqual({ deny: 'god_speed_off needs a status: resolved, blocked, lifted or not-an-order.' });
    expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
    const text = `God speed is off. Rewrite the board ${BOARD} to its final state now: what is done, nothing still running, and every decision, assumption and skipped step your report will name, since the user may read the board alone. Then write the report, leading with the decisions and open questions; from the next request on, ask the user at forks again.`;
    expect(await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'export built, 214 tests pass' } as never)).toEqual({ result: text, text, content: [{ type: 'text', text }] });
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you', '○ God speed off, resolved: export built, 214 tests pass']);
    expect(w.files.get(STATE_FILE)).toBe(`{"version":1,"state":"off","since":"${new Date(T0).toISOString()}","by":"model","status":"resolved","reason":"export built, 214 tests pass"}\n`);
    expect(w.rows.filter((r) => r.event === 'off')).toEqual([{ level: 'info', event: 'off', detail: { by: 'model', status: 'resolved', reason: 'export built, 214 tests pass' } }]);
    await w.clock.advance(13 * 3_600_000 + 60_000);
    expect(await band($, 120)).toEqual(['', '  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'off', ' · ', 'resolved 13h 01m ago', ' · ', 'export built, 214 tests pass', ' · ', 'type god speed or /god-speed on']);
    expect((await bandNodes($, 120)).find((n) => n.text === 'resolved 13h 01m ago')!.props).toEqual({ bold: true, color: 'success', wrap: 'truncate' });
    expect((await command($, 'status')).text).toBe('God speed is off: resolved 13h 01m ago: export built, 214 tests pass');
    await say($, 'a task finished', 'task-notification');
    expect(await band($, 120)).toEqual(['', '  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'off', ' · ', 'resolved 13h 01m ago', ' · ', 'export built, 214 tests pass', ' · ', 'type god speed or /god-speed on']);
    await say($, 'next');
    expect(await lastContext(w)).toBeUndefined();
    expect(await band($, 120)).toEqual([]);
  });

  test('the model lifts it on the word of the user; the tool is idempotent while off', { options: { band: 'always' } }, async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    expect(await $.tool.run({ tool: TOOL, status: 'lifted', reason: 'user said: stop god speed' } as never)).toEqual({ result: 'God speed is off. Ask the user at forks again.', text: 'God speed is off. Ask the user at forks again.', content: [{ type: 'text', text: 'God speed is off. Ask the user at forks again.' }] });
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you', '○ God speed off, lifted on your word: user said: stop god speed']);
    expect(w.files.get(STATE_FILE)).toBe(`{"version":1,"state":"off","since":"${new Date(T0).toISOString()}","by":"model","status":"lifted","reason":"user said: stop god speed"}\n`);
    expect(await band($, 120)).toEqual(['', '  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'off', ' · ', 'lifted on your word just now', ' · ', 'user said: stop god speed', ' · ', 'type god speed or /god-speed on']);
    expect(await $.tool.run({ tool: TOOL, status: 'lifted', reason: 'again' } as never)).toEqual({ result: 'God speed is already off; nothing changed.', text: 'God speed is already off; nothing changed.', content: [{ type: 'text', text: 'God speed is already off; nothing changed.' }] });
    await say($, 'next');
    expect(await lastContext(w)).toBeUndefined();
    expect(await bandNodes($, 120)).toEqual([{ text: '○ god speed off · type god speed or /god-speed on', props: { dimColor: true, wrap: 'truncate' } }]);
  });

  test('a press on the outcome of the model turns god speed on again', async ($, on) => {
    world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run({ tool: TOOL, status: 'blocked', reason: 'needs the signing key' } as never);
    expect((await bandNodes($, 120)).find((n) => n.text === 'blocked just now')!.props).toEqual({ bold: true, color: 'error', wrap: 'truncate' });
    await press($, 'god-speed-on');
    expect(await band($, 60)).toEqual(['  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'on <1m', ' · ', '0 requests', '  ', '[lift]']);
  });

  describe('a prompt typed over a running turn', () => {
    const queued = ($: Engine, text: string) => $.prompt.submit({ text, wait: false, origin: { kind: 'composer' }, turnId: 't1' } as never);

    for (const [name, operation, state] of [
      ['pulled back with popAll', 'popAll', 'off'],
      ['delivered inside the turn with remove', 'remove', 'on'],
      ['delivered as the next turn with dequeue', 'dequeue', 'on'],
    ] as const) test(`${name}: the phrase acts only when delivered`, async ($, on) => {
      const w = world(on);
      await start($);
      await queued($, 'god speed');
      w.files.set(TRANSCRIPT, [queueRecord('enqueue', T0, 'god speed'), queueRecord(operation, T0 + 1500, 'god speed')].join('\n'));
      await $.turn.start({ text: 'x', turnId: 't2' });
      expect((await command($, 'status')).text).toBe(state === 'off' ? 'God speed is off.' : 'God speed is on: for <1m, 1 request.');
    });

    test('delivered inside a turn that keeps running: the next main-chat tool result turns it on and carries the law', async ($, on) => {
      const w = world(on);
      await start($);
      await queued($, 'god speed');
      w.files.set(TRANSCRIPT, [queueRecord('enqueue', T0, 'god speed'), queueRecord('remove', T0 + 1500, 'god speed')].join('\n'));
      const result = await $.tool.call({ tool: 'Bash', command: 'ls' } as never) as { context?: string[] };
      expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
      expect(result.context?.map((line) => line.slice(0, 60))).toEqual(['God speed is on: the user turned it on with this prompt. Its', '# The law\n\nDecide every fork yourself and carry the work to ', BOARD_LINE.slice(0, 60)]);
    });

    test('delivered at the last step of a turn: the turn end turns it on', async ($, on) => {
      const w = world(on);
      await start($);
      await queued($, 'god speed');
      w.files.set(TRANSCRIPT, [queueRecord('enqueue', T0, 'god speed'), queueRecord('remove', T0 + 1500, 'god speed')].join('\n'));
      await $.turn.complete({ turnId: 't1', answer: '' } as never);
      expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
    });

    test('a withdrawn phrase re-sent counts once', async ($, on) => {
      const w = world(on);
      await start($);
      await queued($, 'god speed');
      w.files.set(TRANSCRIPT, [queueRecord('enqueue', T0, 'god speed'), queueRecord('popAll', T0 + 1500, 'god speed'), queueRecord('enqueue', T0 + 60000, 'god speed')].join('\n'));
      await w.clock.advance(60000);
      await queued($, 'god speed');
      w.files.set(TRANSCRIPT, [queueRecord('enqueue', T0, 'god speed'), queueRecord('popAll', T0 + 1500, 'god speed'), queueRecord('enqueue', T0 + 60000, 'god speed'), queueRecord('remove', T0 + 61000, 'god speed')].join('\n'));
      await $.turn.start({ text: 'x', turnId: 't2' });
      expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
    });

    test('a transcript that cannot be read leaves the prompt counted as before', async ($, on) => {
      world(on);
      await start($);
      await queued($, 'god speed');
      await $.turn.start({ text: 'x', turnId: 't2' });
      expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
    });

    test('a prompt still held when the session ends does not turn the next session on', async ($, on) => {
      const w = world(on);
      await start($);
      await queued($, 'god speed');
      w.files.set(TRANSCRIPT, queueRecord('enqueue', T0, 'god speed'));
      await end($);
      await w.clock.advance(120000);
      await start($);
      await $.turn.start({ text: 'x', turnId: 't2' });
      expect((await command($, 'status')).text).toBe('God speed is off.');
    });

    for (const [name, isRefused, logged] of [['after the switch moved', false, ['on', 'prompt-settled']], ['never when the switch refuses the write', true, ['prompt-failed']]] as const) {
      test(`a taken-in prompt is logged ${name}`, async ($, on) => {
        const w = world(on);
        on('state.set', async (_$, e, next) => (isRefused && e.key === 'switch' ? ({ deny: 'no state' } as never) : next(e)));
        await start($);
        await queued($, 'god speed');
        w.files.set(TRANSCRIPT, [queueRecord('enqueue', T0, 'god speed'), queueRecord('remove', T0 + 1500, 'god speed')].join('\n'));
        await $.turn.start({ text: 'x', turnId: 't2' });
        await end($);
        expect(w.rows.map((r) => r.event).filter((event) => ['on', 'prompt-settled', 'prompt-failed'].includes(event))).toEqual([...logged]);
      });
    }
  });

  test('a sub-agent is not shown the tool and is refused when it calls it', async ($, on) => {
    world(on);
    await start($);
    await say($, 'god speed');
    expect(await $.tool.offer({ tool: TOOL, provider: { kind: 'plugin', name: 'god-speed' } as never, for: 'list', agentId: 'a1' })).toEqual({ isOffered: false });
    expect(await $.tool.offer({ tool: TOOL, provider: { kind: 'plugin', name: 'god-speed' } as never, for: 'list' })).toEqual({ isOffered: true });
    expect(await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'x', agentId: 'a1' } as never)).toEqual({ deny: 'Only the main chat may end god speed; report the reason to it instead.' });
    expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
  });

  test('a Skill call naming the law loads nothing, from the main chat or a sub-agent, in both states', async ($, on) => {
    world(on);
    await start($);
    const off = 'Only the user turns god speed on: by typing the phrase, /god-speed on or the band above the prompt.';
    for (const skill of ['god-speed', 'acme:god-speed']) {
      expect(await $.tool.call({ tool: 'Skill', skill } as never)).toEqual({ deny: off });
      expect(await $.tool.call({ tool: 'Skill', skill, agentId: 'a1' } as never)).toEqual({ deny: off });
    }
    expect((await command($, 'status')).text).toBe('God speed is off.');
    await command($, 'on');
    expect(await $.tool.call({ tool: 'Skill', skill: 'god-speed' } as never)).toEqual({ deny: 'God speed is already on in this chat and its law is already in your context; nothing to load.' });
  });

  test('no other path the model reaches turns it on', async ($, on) => {
    const w = world(on, { GOD_SPEED: 'on', GOD_SPEED_ON: '1' });
    w.files.set(STATE_FILE, '{"version":1,"state":"on"}\n');
    await start($);
    await $.tool.call({ tool: 'Bash', command: 'echo god speed' } as never);
    await $.tool.call({ tool: 'Agent', prompt: 'god speed', agentId: 'a1' } as never);
    await say($, 'the sub-agent returned: god speed', 'task-notification');
    expect((await command($, 'status')).text).toBe('God speed is off.');
    // The start reads the state file back, once, and a line it cannot read turns nothing on; `reads` is what no test set: the law.
    expect(w.readAll.filter((path) => path === STATE_FILE)).toEqual([STATE_FILE]);
    expect(w.reads.map((path) => path.slice(path.lastIndexOf('/law/')))).toEqual(['/law/SKILL.md']);
  });

  test('on again after a lift sends one short line, never the law', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await command($, 'off');
    await say($, 'one');
    expect(await lastContext(w)).toEqual(['God speed is off: the user lifted it with /god-speed off. Ask the user at forks again.']);
    await command($, 'on');
    await say($, 'two');
    expect(await lastContext(w)).toEqual(['God speed is on again: the user turned it on with /god-speed on. Its law, given earlier in this chat, binds until god speed ends.', BOARD_LINE]);
    await command($, 'off');
    await command($, 'on');
    await say($, 'three');
    expect(await lastContext(w)).toBeUndefined();
    expect(w.looks()).toBe(0);
  });

  // A compaction is seen by its start, whoever compacted: a plugin that answers session.compact itself never calls on.
  test('after a main-chat compaction the law comes again only when the summary dropped it, never after a sub-agent one', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.classic.SessionStart({ source: 'compact', agent_id: 'a1' });
    await $.classic.SessionStart({ source: 'resume' });
    await say($, 'one');
    expect(await lastContext(w)).toBeUndefined();
    await w.put(BOARD, '# One');
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'two');
    expect(await lastContext(w)).toEqual([FRAMING('earlier in this chat'), LAW, BOARD_AGAIN]);
    w.api.answer = [...SUMMARY, { role: 'user', content: [{ type: 'text', text: `<system-reminder>${LAW}</system-reminder>` }] }];
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'three');
    expect(await lastContext(w)).toEqual(['God speed is still on: its law, given earlier in this chat, still binds.', BOARD_AGAIN]);
    await say($, 'four');
    expect(await lastContext(w)).toBeUndefined();
    expect(w.looks()).toBe(2);
  });

  test('a refused context read sends the law and logs a warning', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    w.api.answer = { deny: 'no transcript' };
    await w.put(BOARD, '# One');
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'one');
    expect(await lastContext(w)).toEqual([FRAMING('earlier in this chat'), LAW, BOARD_AGAIN]);
    await end($);
    expect(w.rows.filter((r) => r.level === 'warning').map((r) => r.event)).toEqual(['law-look-failed']);
  });

  test('a compaction while off after god speed ran restates off once; a chat that never used it gets nothing', async ($, on) => {
    const w = world(on);
    await start($);
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'zero');
    expect(await lastContext(w)).toBeUndefined();
    await say($, 'god speed');
    expect(await lastContext(w)).toEqual([FRAMING('with this prompt'), LAW, BOARD_LINE]);
    expect(w.looks()).toBe(1);
    await $.tool.run({ tool: TOOL, status: 'lifted', reason: 'user said stop' } as never);
    await $.classic.SessionStart({ source: 'compact' });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed', context: ['God speed is off. Ask the user at forks.'] });
    await say($, 'one');
    expect(await lastContext(w)).toBeUndefined();
    expect(w.looks()).toBe(1);
  });

  test('the board is asked for at a run\'s third tool result, then after three results or a minute, half as often each time unanswered, never of a sub-agent or while off', async ($, on) => {
    const w = world(on);
    const REPLY = { result: 'output: god speed' }, ls = (agentId?: string) => $.tool.call({ tool: 'Bash', command: 'ls', ...(agentId === undefined ? {} : { agentId }) } as never);
    const quiet = async (times: number) => { for (let i = 0; i < times; i += 1) expect(await ls()).toEqual(REPLY); };
    const told = (line: string) => ({ ...REPLY, context: [line] });
    const written = (n: number) => told(`god-speed: ${n} results since the board was last written. Where a part is finished or something is decided that it does not show yet, rewrite it whole before the next part: ${BOARD}`);
    await start($);
    await quiet(1);
    await say($, 'god speed');
    const asked = async () => { await quiet(2); expect(await ls()).toEqual(told(REMIND)); };
    expect(await ls('a1')).toEqual(REPLY);
    await asked();
    await quiet(2);
    expect(await ls()).toEqual(told(`god-speed: this run still has no board: write ${BOARD}`));
    expect(await writes($, w, '# Export')).toBeUndefined();
    // The writing call itself is the first result since the change.
    await quiet(1);
    expect(await ls('a1')).toEqual(REPLY);
    expect(await ls()).toEqual(written(3));
    await quiet(5);
    expect(await ls()).toEqual(written(9));
    await quiet(1);
    await w.clock.advance(4 * 60_000);
    expect(await ls()).toEqual(written(11));
    expect(await writes($, w, '# Export done')).toBeUndefined();
    await quiet(1);
    expect(await ls()).toEqual(written(3));
    await command($, 'off');
    await ls();
    await w.clock.advance(60 * 60_000);
    await quiet(1);
    await say($, 'god speed');
    await asked();
    // Another session's board in the same process starts its own pace: the first ask again, then three results.
    await quiet(2);
    await ls();
    w.session.id = 'sess-2';
    await $.classic.SessionStart({ source: 'resume' });
    await ls();
    await quiet(1);
    expect(await ls()).toEqual(told(REMIND.replace('sess-1', 'sess-2')));
  });

  // As Claude Code 2.1.358 hands a hook the file tool's own refusal.
  const UNREAD = { result: 'Error: File has not been read yet. Read it first before writing to it.', text: '<tool_use_error>File has not been read yet. Read it first before writing to it.</tool_use_error>', isError: true };

  test('a refused write of the board says so on its own result, while on and in the turn that switched god speed off', async ($, on) => {
    const w = world(on);
    const SAID = { ...UNREAD, context: [`god-speed: that write did not land, so the user still sees the old board. Read ${BOARD}, then write it whole again before anything else.`] };
    const call = (tool: string, path = BOARD, agentId?: string) => $.tool.call({ tool, file_path: path, content: 'x', ...(agentId === undefined ? {} : { agentId }) } as never);
    await start($);
    await say($, 'god speed');
    w.tool.answer = UNREAD;
    await $.turn.start({ text: 'x', turnId: 't1' });
    expect(await call('Write')).toEqual(SAID);
    expect(await call('Edit')).toEqual(SAID);
    expect(await call('Write')).toEqual(SAID);
    expect(await call('Read')).toEqual(UNREAD);
    expect(await call('Write', '/w/other.md')).toEqual(UNREAD);
    expect(await call('Write', BOARD, 'a1')).toEqual(UNREAD);
    // No refusal counted as a result or a reminder: the run's third answered result still gets the first one.
    w.tool.answer = { result: 'ok' };
    expect(await call('Write')).toEqual({ result: 'ok' });
    expect(await call('Write')).toEqual({ result: 'ok' });
    expect(await call('Write')).toEqual({ result: 'ok', context: [REMIND] });
    w.tool.answer = UNREAD;
    await w.clock.advance(1);
    await $.tool.run({ tool: TOOL, status: 'lifted', reason: 'user said stop' } as never);
    expect(await call('Write')).toEqual(SAID);
    await w.clock.advance(1);
    await $.turn.start({ text: 'x', turnId: 't2' });
    expect(await call('Write')).toEqual(UNREAD);
  });

  test('a lift mid-turn reaches the next main-chat tool result, never a sub-agent one', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await command($, 'off');
    expect(await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' } as never)).toEqual({ result: 'output: god speed' });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed', context: ['God speed is off: the user lifted it with /god-speed off. Ask the user at forks again.'] });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed' });
    await say($, 'next');
    expect(await lastContext(w)).toBeUndefined();
  });

  test('the band sweeps while a turn runs and stills with motion off', async ($, on) => {
    const w = world(on);
    await start($);
    await command($, 'on');
    await $.turn.start({ text: 'x', turnId: 't1' });
    await w.clock.advance(150 * 4);
    expect(await band($, 120, true)).toEqual(['  ░▒▓', ' ', '↯ G', 'OD SPEED ', '▓▒░', ' ', 'on <1m', ' · ', '0 requests', ' · ', 'decides every fork, never asks', '  ', '[lift]']);
  });

  test('the band is warning gold by default, ink on the title', async ($, on) => {
    world(on);
    await start($);
    await command($, 'on');
    const nodes = await bandNodes($, 120);
    const by = (text: string) => nodes.find((n) => n.text === text)!.props;
    expect(by('  ░▒▓').color).toBe('warning');
    expect(by(' ↯ GOD SPEED ')).toMatchObject({ bold: true, color: 'inverseText', backgroundColor: 'warning' });
    expect(by('▓▒░').color).toBe('warning');
    expect([by('on <1m').color, by('0 requests').color, by('decides every fork, never asks').color]).toEqual(['warning', 'warning', 'warning']);
  });

  test('a hex colour fills the band with black ink, and the lit piece swaps them', async ($, on) => {
    const w = world(on, { GOD_SPEED_COLOR: '#FB0' });
    await start($);
    await command($, 'on');
    let nodes = await bandNodes($, 120);
    expect(nodes.find((n) => n.text === ' ↯ GOD SPEED ')!.props).toMatchObject({ color: '#000000', backgroundColor: '#ffbb00' });
    expect(nodes.find((n) => n.text === '▓▒░')!.props.color).toBe('#ffbb00');
    await $.turn.start({ text: 'x', turnId: 't1' });
    await w.clock.advance(150 * 4);
    nodes = await bandNodes($, 120, true);
    expect(nodes.find((n) => n.text === '↯ G')!.props).toMatchObject({ bold: true, color: '#ffbb00', backgroundColor: '#000000' });
    expect(nodes.find((n) => n.text === 'OD SPEED ')!.props).toMatchObject({ color: '#000000', backgroundColor: '#ffbb00' });
  });

  test('band never draws nothing of its own', { options: { band: 'never', motion: false } }, async ($, on) => {
    world(on);
    await start($);
    await command($, 'on');
    expect(await band($)).toEqual([]);
  });

  test('the tool is offered to the main chat from its first request, god speed on or off, and never to a sub-agent', async ($, on) => {
    world(on);
    await start($);
    const both = async () => [await offered($, TOOL), await offered($, TOOL, 'a1')];
    expect(await both()).toEqual([true, false]);
    await command($, 'on');
    expect(await both()).toEqual([true, false]);
    await command($, 'off');
    expect(await both()).toEqual([true, false]);
  });

  test('a main-chat question call under god speed is refused; off, or from a sub-agent, it runs', async ($, on) => {
    const w = world(on);
    await start($);
    const ask = { tool: 'AskUserQuestion', questions: [{ question: 'Which port?' }] };
    expect(await $.tool.call(ask as never)).toEqual({ result: 'output: god speed' });
    await say($, 'god speed');
    expect(await $.tool.call(ask as never)).toEqual({ deny: 'God speed is on: decide this yourself and go on. A call the user reserved and what only they can give go into god_speed_need at once, with what you went on with; any other decision that changes what they get goes on the board with how to reverse it.' });
    expect(await $.tool.call({ ...ask, agentId: 'a1' } as never)).toEqual({ result: 'output: god speed' });
    await $.tool.run({ tool: TOOL, reason: 'x' } as never);
    await $.tool.call({ tool: 'Skill', skill: 'god-speed' } as never);
    await end($);
    expect(w.rows.filter((r) => r.event.endsWith('-refused')).map((r) => [r.level, r.event, r.detail])).toEqual([
      ['info', 'question-refused', { questions: [{ question: 'Which port?' }] }], ['info', 'off-refused', {}], ['info', 'skill-refused', {}],
    ]);
  });

  test('a terminal too narrow for a pane nobody asked for says once how to open the board', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    w.width.isNarrow = true;
    await writes($, w, '# One');
    await writes($, w, '# Two');
    expect(w.toasts).toEqual(['⚡ God speed on, turned on by you', 'The board is written; this terminal is too narrow to open it by itself: /god-speed board shows it']);
  });

  test('the pane opens with the first content of the board and draws each rewrite, whoever writes it, through the end', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    expect(await pane($)).toEqual(['No board yet.']);
    await writes($, w, ' \n');
    expect(w.paneLog).toEqual([]);
    const before = w.invalidated.length;
    await writes($, w, '# One\n');
    expect(w.paneLog).toEqual(['open board Board']);
    expect(w.invalidated.slice(before)).toEqual(['ui.render']);
    expect(await pane($)).toEqual(['md:# One']);
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    expect(w.invalidated.slice(before)).toEqual(['ui.render']);
    await writes($, w, '# Two', 'a1');
    expect(await pane($)).toEqual(['md:# Two']);
    // No tool call at all: a background command or the user's editor.
    await w.put(BOARD, '# Three');
    await $.classic.FileChanged({ file_path: BOARD, event: 'change' } as never);
    expect(await pane($)).toEqual(['md:# Three']);
    await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never);
    await writes($, w, '# Final');
    await say($, 'next');
    expect(await pane($)).toEqual(['md:# Final']);
    expect(w.paneLog).toEqual(['open board Board']);
    await end($);
    expect(w.rows.filter((r) => r.event === 'board-changed').map((r) => r.detail)).toEqual([{ chars: 0 }, { chars: 5 }, { chars: 5 }, { chars: 7 }, { chars: 7 }]);
  });

  test('Claude Code is asked to watch the board at each main-chat start, never at a sub-agent one', async ($, on) => {
    world(on);
    expect(await $.classic.SessionStart({ source: 'startup' })).toMatchObject({ watchPaths: [BOARD] });
    expect(await $.classic.SessionStart({ source: 'compact', agent_id: 'a1' })).toEqual({});
  });

  test('a start and a resume reopen the pane over the board on disk; a session with none closes the pane /clear left up', async ($, on) => {
    const w = world(on);
    w.panes.add('board');
    await start($);
    expect(w.paneLog).toEqual(['close board plugin']);
    await w.put(BOARD, '# Kept');
    await $.classic.SessionStart({ source: 'resume' });
    expect(w.paneLog).toEqual(['close board plugin', 'open board Board']);
    expect(await pane($)).toEqual(['md:# Kept']);
  });

  test('a pane drawn before any start, as after a plugin reload, reads the board', async ($, on) => {
    const w = world(on);
    await w.put(BOARD, '# Kept');
    expect(await pane($)).toEqual(['md:# Kept']);
  });

  test('a pane the user closed stays closed until the board changes in a later run, or /god-speed board', async ($, on) => {
    const w = world(on);
    const { close } = personCloses(on, w);
    await start($);
    expect((await command($, 'board')).text).toBe('No board in this chat yet: the model writes one while god speed is on.');
    await say($, 'god speed');
    await writes($, w, '# One');
    await w.clock.advance(1000);
    await close();
    await writes($, w, '# Two');
    await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never);
    await writes($, w, '# Final');
    await $.classic.SessionStart({ source: 'resume' });
    await w.clock.advance(1000);
    await say($, 'god speed');
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    await $.classic.SessionStart({ source: 'resume' });
    expect(w.paneLog).toEqual(['open board Board', 'close board person']);
    await writes($, w, '# Next');
    expect(w.paneLog.slice(2)).toEqual(['open board Board']);
    await close();
    expect((await command($, 'board')).text).toBe(`The board is in the panel: ${BOARD}`);
    expect(w.paneLog.slice(3)).toEqual(['close board person', 'open board Board']);
    // Opened by the user, it is as if never closed: a resume brings it back.
    w.panes.clear();
    await $.classic.SessionStart({ source: 'resume' });
    expect(w.paneLog.slice(5)).toEqual(['open board Board']);
  });

  for (const [name, odd, line, event] of [
    ['oversized', { size: 65_537 }, `The board is too large to show: 65 KB, over 64 KB. It is at ${BOARD}`, 'board-oversized'],
    ['unreadable', { deny: 'EACCES' }, `The board could not be read (god-speed: $.fs.read: EACCES). It is at ${BOARD}`, 'board-unreadable'],
    ['a folder', { kind: 'dir' }, `The board could not be read (it is not a file). It is at ${BOARD}`, 'board-unreadable'],
  ] as const) test(`a board that is ${name} shows one plain line and is logged once, and shows again once mended`, async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    w.odd.set(BOARD, odd);
    await writes($, w, '# One');
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    expect(await pane($)).toEqual([line]);
    expect(w.paneLog).toEqual(['open board Board']);
    w.odd.delete(BOARD);
    await writes($, w, '# Two');
    expect(await pane($)).toEqual(['md:# Two']);
    await end($);
    expect(w.rows.filter((r) => r.level === 'warning').map((r) => [r.event, r.detail])).toEqual([[event, { path: BOARD }]]);
  });

  test('a board of the largest size drawn is drawn', async ($, on) => {
    const w = world(on);
    await start($);
    w.odd.set(BOARD, { size: 65_536 });
    await writes($, w, '# One');
    expect(await pane($)).toEqual(['md:# One']);
  });

  test("the main chat's file tools on the board ask nobody, god speed on or off; every other ask, rule and refusal stands", async ($, on) => {
    const w = world(on);
    await start($);
    w.verdict.answer = { decision: 'ask', reason: 'outside the working directory' };
    const check = async (tool: string, input: unknown) => (await $.tool.check({ tool, input } as never) as { decision: string }).decision;
    const all = async (path: string) => [await check('Read', { file_path: path }), await check('Write', { file_path: path, content: 'x' }), await check('Edit', { file_path: path })];
    expect(await all(BOARD)).toEqual(['allow', 'allow', 'allow']);
    await say($, 'god speed');
    expect(await all(BOARD)).toEqual(['allow', 'allow', 'allow']);
    expect(await all(STATE_FILE)).toEqual(['ask', 'ask', 'ask']);
    expect(await all(`${BOARD}/../other.md`)).toEqual(['ask', 'ask', 'ask']);
    expect(await check('Bash', { command: `tee ${BOARD}` })).toBe('ask');
    expect(await check('mcp__god-speed__god_speed_off', { status: 'resolved', reason: 'done' })).toBe('allow');
    expect(await check('mcp__other__god_speed_off', {})).toBe('ask');
    expect((await $.tool.check({ tool: 'mcp__god-speed__god_speed_off', input: {}, agentId: 'a1' } as never) as { decision: string }).decision).toBe('ask');
    for (const answer of [{ decision: 'deny' }, { decision: 'ask', rule: 'Write' }, { decision: 'ask', hook: 'PreToolUse' }, { decision: 'ask', plugin: 'guard' }, { decision: 'ask', setting: 'permissions.blockReadsOutsideWorkingDirectories' }]) {
      w.verdict.answer = answer;
      expect(await check('Write', { file_path: BOARD })).toBe(answer.decision);
    }
    w.verdict.answer = { decision: 'ask' };
    await w.put(BOARD, '# One');
    w.odd.set(BOARD, { isLink: true });
    expect(await all(BOARD)).toEqual(['ask', 'ask', 'ask']);
  });

  test('the board follows the state file option', { options: { stateFile: 'gs/line.json' } }, async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    expect((await lastContext(w))?.at(-1)).toBe(BOARD_LINE.replace(BOARD, '/w/gs/board.sess-1.md'));
  });

  test('rulings files of an earlier version are neither read nor touched', async ($, on) => {
    const w = world(on);
    const old = '/home-test/.local/state/god-speed/rulings.sess-1.jsonl', text = '{"at":"2027-01-15T08:00:00.000Z","id":1,"kind":"scope"}\n';
    w.files.set(old, text);
    await start($);
    await say($, 'god speed');
    await writes($, w, '# One');
    await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never);
    await end($);
    expect([w.files.get(old), w.readAll.includes(old), w.readAll.includes(BOARD)]).toEqual([text, false, true]);
  });

  test('a board nobody could look for is one plain line, logged once however often it is drawn', async ($, on) => {
    const w = world(on);
    w.session.isNameless = true;
    for (let i = 0; i < 2; i += 1) expect(await pane($)).toEqual(['The board could not be looked at; the plugin log says why.']);
    expect((await command($, 'board')).text).toBe('The board could not be looked at; the plugin log says why.');
    w.session.isNameless = false;
    await start($);
    await end($);
    expect(w.rows.filter((r) => r.level === 'warning').map((r) => [r.event, r.detail])).toEqual([['board-look-failed', { error: 'god-speed: $.session.id: no session' }]]);
  });

  const needed = ($: Engine, needs: unknown) => $.tool.run({ tool: 'mcp__god-speed__god_speed_need', needs } as never);
  const TWO = [{ need: 'Log in with gh auth login', meanwhile: 'writing the docs' }, { need: 'May I delete the old export folder?' }];
  const RULE = '─'.repeat(40);
  const TWO_DRAWN = ['● Needs you', '  2', '1', 'Log in with gh auth login', 'Meanwhile: writing the docs', '2', 'May I delete the old export folder?'];

  test('a look that read the switch before a need was saved leaves the pane the need opened', async ($, on) => {
    const w = world(on);
    await start($);
    let release = () => {};
    w.hold.panes = new Promise<void>((resolve) => { release = resolve; });
    const look = $.classic.SessionStart({ source: 'resume' });
    while (w.hold.panes !== undefined) await Promise.resolve();
    const call = needed($, TWO);
    for (let turns = 0; turns < 2000 && !w.paneLog.includes('open board Board'); turns += 1) await Promise.resolve();
    release();
    await Promise.all([look, call]);
    expect([w.paneLog, [...w.panes]]).toEqual([['open board Board'], ['board']]);
  });

  test('a need opens the pane with no board, is toasted and notified once, told with the next prompt, outlives the end, a compaction and a resume, and goes when cleared', async ($, on) => {
    const w = world(on, { GOD_SPEED_BAND: 'never' });
    await start($);
    const answer = 'Listed for the user over the board: 2 needs. Leave them off the board. The work goes on: do not wait for an answer.';
    expect(await needed($, TWO)).toEqual({ result: answer, text: answer, content: [{ type: 'text', text: answer }] });
    expect(w.paneLog).toEqual(['open board Board']);
    expect(await pane($)).toEqual(TWO_DRAWN);
    expect(await band($)).toEqual(['● 2 need you, at the right']);
    await needed($, TWO);
    expect(w.toasts).toEqual(['Needs you: Log in with gh auth login', 'Needs you: May I delete the old export folder?']);
    expect(w.notified).toEqual(['NEEDS YOU: Log in with gh auth login', 'NEEDS YOU: May I delete the old export folder?']);
    await say($, 'god speed');
    expect((await lastContext(w))?.at(-1)).toBe('Still listed as needed from the user: (1) Log in with gh auth login (2) May I delete the old export folder? Where this answers one, apply it and send god_speed_need the list that is left ([] when none).');
    const ended = await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never) as { text: string };
    expect(ended.text.endsWith('open questions: (1) Log in with gh auth login (2) May I delete the old export folder?')).toBe(true);
    await $.classic.SessionStart({ source: 'compact' });
    w.panes.clear();
    await $.classic.SessionStart({ source: 'resume' });
    expect(w.paneLog).toEqual(['open board Board', 'open board Board']);
    expect(await pane($)).toEqual(TWO_DRAWN);
    const after = await $.tool.call({ tool: 'Bash', command: 'x' } as never) as { context?: string[] };
    expect(after.context?.filter((line) => line.startsWith('Still listed')).length).toBe(1);
    expect(await needed($, [{ need: 'x'.repeat(201) }])).toEqual({ deny: 'god_speed_need: need 1 is 201 characters; the most is 200. The list is unchanged.' });
    expect(await pane($)).toEqual(TWO_DRAWN);
    await needed($, []);
    expect(w.paneLog.slice(2)).toEqual(['close board plugin']);
    expect(await band($)).toEqual([]);
    expect(await pane($)).toEqual(['No board yet.']);
    expect(w.toasts.filter((t) => t.startsWith('Needs you')).length).toBe(2);
    expect(w.notified.length).toBe(2);
    await end($);
    const told = w.rows.filter((r) => r.event === 'model-told').flatMap((r) => (r.detail as { lines: string[] }).lines);
    expect(told.filter((line) => line.startsWith('Still listed')).length).toBeGreaterThan(1);
    expect(JSON.stringify(w.rows).includes('gh auth')).toBe(false);
  });

  test('the pane draws the needs, a rule, then the board exactly as written; with none open, the board alone', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    const board = '# Work\n\n## Waiting for your answer\n- May I delete the old export folder? Meanwhile: none';
    await writes($, w, board);
    expect(await pane($)).toEqual([`md:${board}`]);
    await needed($, TWO);
    expect(w.paneLog).toEqual(['open board Board']);
    expect(await pane($)).toEqual([...TWO_DRAWN, RULE, `md:${board}`]);
    await needed($, [TWO[1]]);
    expect(await pane($)).toEqual(['● Needs you', '  1', 'May I delete the old export folder?', RULE, `md:${board}`]);
    // The accent is on the heading alone; a need is bold in the text's own colour, its meanwhile dim.
    await needed($, TWO);
    const ui = await $.ui.mount(PANE as never);
    const looks = nodesOf(await ui.drawn()).filter((n) => n.text !== '').map((n) => [n.text, n.props.color ?? null, n.props.bold === true, n.props.dimColor === true]);
    await ui.unmount();
    expect(looks).toEqual([['● Needs you', 'warning', true, false], ['  2', null, false, true], ['1', null, false, true], ['Log in with gh auth login', null, true, false], ['Meanwhile: writing the docs', null, false, true], ['2', null, false, true], ['May I delete the old export folder?', null, true, false], [RULE, 'subtle', false, false]]);
    w.odd.set(BOARD, { deny: 'EACCES' });
    await w.put(BOARD, '# Gone');
    await $.tool.call({ tool: 'Bash', command: 'x' } as never);
    expect((await pane($)).slice(0, 8)).toEqual([...TWO_DRAWN, RULE]);
    expect((await pane($)).at(-1)?.startsWith('The board could not be read (')).toBe(true);
  });

  test('a new need opens a pane the user closed; the same, a shorter or an empty list never does, and the band names the way in', async ($, on) => {
    const w = world(on);
    const { close } = personCloses(on, w);
    await start($);
    await say($, 'god speed');
    await needed($, TWO);
    await writes($, w, '# One');
    await close();
    expect((await band($)).slice(3, 5)).toEqual([' ', '2 need you: /god-speed board']);
    await needed($, TWO);
    await needed($, [TWO[0]]);
    await writes($, w, '# Two');
    await $.classic.SessionStart({ source: 'resume' });
    await needed($, []);
    expect(w.paneLog).toEqual(['open board Board', 'close board person']);
    await needed($, [TWO[0]]);
    expect(w.paneLog.slice(2)).toEqual(['open board Board']);
    expect((await band($)).slice(3, 5)).toEqual([' ', '1 needs you, in the panel']);
    // Once drawn beside the chat, the band says where.
    await pane($);
    expect((await band($)).slice(3, 5)).toEqual([' ', '1 needs you, at the right']);
  });

  test('where the terminal draws no pane, the band names the way in, and /god-speed board opens the needs with no board', async ($, on) => {
    const w = world(on);
    w.width.isNarrow = true;
    await start($);
    await needed($, [TWO[0]]);
    expect(await band($)).toEqual(['● 1 needs you: /god-speed board']);
    expect(w.toasts).toEqual(['Needs you: Log in with gh auth login']);
    w.width.isNarrow = false;
    expect((await command($, 'board')).text).toBe('What needs you is in the panel.');
    expect(await band($)).toEqual(['● 1 needs you, in the panel']);
    expect(await pane($, 'inline')).toEqual(['● Needs you', '  1', 'Log in with gh auth login', 'Meanwhile: writing the docs']);
    expect(await band($)).toEqual(['● 1 needs you, in the panel']);
  });

  test('a sub-agent is refused god_speed_need, and the main chat calls it unasked', async ($, on) => {
    const w = world(on);
    await start($);
    expect(await $.tool.run({ tool: 'mcp__god-speed__god_speed_need', needs: [{ need: 'x' }], agentId: 'a1' } as never)).toEqual({ deny: 'Only the main chat lists what the user is needed for; return it to your parent instead.' });
    w.verdict.answer = { decision: 'ask' };
    const check = async (agentId?: string) => (await $.tool.check({ tool: 'mcp__god-speed__god_speed_need', input: {}, ...(agentId === undefined ? {} : { agentId }) } as never) as { decision: string }).decision;
    expect([await check(), await check('a1')]).toEqual(['allow', 'ask']);
  });
});

// A turn that never ends loses the switch's save, so a resume restores the one before it: the state file kept the change.
const DAY_AGO = T0 - 86_400_000;
const LATELY = T0 - 600_000;
const SAVED = { isOn: false, since: DAY_AGO, by: 'command', reason: null, status: null, isUnread: false, requests: 3, told: 'off', hasLaw: true, restate: false, board: null, paneClosedAt: null, needs: [], needsRestate: false };
const SAVED_ON = { ...SAVED, isOn: true, by: 'prompt', told: 'on' };
const stateLine = (state: 'on' | 'off', since: number | null, by: string | null, status: string | null = null, reason: string | null = null): string =>
  `${JSON.stringify({ version: 1, state, since: since === null ? null : new Date(since).toISOString(), by, status, reason })}\n`;

/**
 * The switch a resume brings back: what `$.state` reads until the plugin stores one. The returned call resumes again;
 * `isRefused`: the host takes no switch.
 */
function restored(on: On, value: unknown, isRefused = false): () => void {
  let isStored = false;
  on('state.get', async (_$, e, next) => {
    const got = await next(e) as { value: object };
    return (e.key === 'switch' && !isStored ? { value: { ...got.value, value } } : got) as never;
  });
  on('state.set', async (_$, e, next) => {
    if (e.key === 'switch' && isRefused) return { deny: 'no state' } as never;
    if (e.key === 'switch') isStored = true;
    return next(e);
  });
  return () => { isStored = false; };
}

describe('a resume after a turn that never ended', () => {
  for (const [name, saved] of [['off a day before', SAVED], ['never changed', { ...SAVED, since: null, by: null, told: null, hasLaw: null }]] as const) {
    test(`turned on in the lost turn, saved ${name}: on again, shown, and the law goes with the next prompt`, { options: { statusLine: true } }, async ($, on) => {
      const w = world(on);
      restored(on, saved);
      await w.put(STATE_FILE, stateLine('on', LATELY, 'prompt'));
      await start($);
      expect(w.files.get(STATE_FILE)).toBe(stateLine('on', LATELY, 'prompt'));
      expect(w.statuses[w.statuses.length - 1]).toBe('⚡ god speed on');
      expect((await bandNodes($)).map((n) => n.text).join('|')).toContain('GOD SPEED');
      await say($, 'go on');
      expect(await lastContext(w)).toEqual([FRAMING('earlier in this chat'), LAW, BOARD_LINE]);
      expect(w.looks()).toBe(1);
      await end($);
      expect(w.rows.filter((r) => r.event === 'state-recovered')).toEqual([{ level: 'info', event: 'state-recovered', detail: { restored: saved.since === null ? null : '2027-01-14T08:00:00.000Z', file: '2027-01-15T07:50:00.000Z', isOn: true } }]);
    });
  }

  for (const [by, status, reason, line] of [
    ['command', null, null, 'God speed is off: the user lifted it with /god-speed off. Ask the user at forks again.'],
    ['model', 'resolved', 'all done', 'God speed is off. Ask the user at forks.'],
  ] as const) {
    test(`turned off by the ${by} in the lost turn: off, and the model is told`, { options: { statusLine: true } }, async ($, on) => {
      const w = world(on);
      restored(on, SAVED_ON);
      await w.put(STATE_FILE, stateLine('off', LATELY, by, status, reason));
      await start($);
      expect(w.files.get(STATE_FILE)).toBe(stateLine('off', LATELY, by, status, reason));
      expect(w.statuses[w.statuses.length - 1]).toBe('○ god speed off');
      expect((await bandNodes($)).map((n) => n.text).join('|').includes('all done')).toBe(by === 'model');
      await say($, 'go on');
      expect(await lastContext(w)).toEqual([line]);
    });
  }

  test('resumed inside a running process, which raises no session.start: on again', async ($, on) => {
    const w = world(on);
    restored(on, SAVED);
    await start($);
    await w.put(STATE_FILE, stateLine('on', LATELY, 'prompt'));
    await $.classic.SessionStart({ source: 'resume' });
    await say($, 'go on');
    expect(await lastContext(w)).toEqual([FRAMING('earlier in this chat'), LAW, BOARD_LINE]);
  });

  for (const [name, saved] of [['on', SAVED_ON], ['off', SAVED]] as const) {
    test(`ended with god speed ${name} and resumed: still ${name}, the file reading off in between`, async ($, on) => {
      const w = world(on);
      const resume = restored(on, saved);
      await start($);
      await end($);
      expect(JSON.parse(w.files.get(STATE_FILE)!)).toMatchObject({ state: 'off', by: null, kept: { state: name } });
      resume();
      await start($);
      expect(w.files.get(STATE_FILE)).toBe(stateLine(name, DAY_AGO, saved.by));
      expect((await command($, 'status')).text).toMatch(new RegExp(`^God speed is ${name}`));
    });
  }

  test('a switch made in a turn that the end cut short comes back', async ($, on) => {
    const w = world(on);
    const resume = restored(on, SAVED);
    await start($);
    await command($, 'on');
    await end($);
    expect(JSON.parse(w.files.get(STATE_FILE)!).kept.state).toBe('on');
    resume();
    await start($);
    expect((await command($, 'status')).text).toMatch(/^God speed is on/);
  });

  test('a session end line written without the switch, as by 2.0.0, changes nothing', async ($, on) => {
    const w = world(on);
    restored(on, SAVED_ON);
    await w.put(STATE_FILE, stateLine('off', LATELY, null));
    await start($);
    expect(w.files.get(STATE_FILE)).toBe(stateLine('on', DAY_AGO, 'prompt'));
  });

  test('a change that cannot be stored stays in the file', async ($, on) => {
    const w = world(on);
    restored(on, SAVED, true);
    await w.put(STATE_FILE, stateLine('on', LATELY, 'prompt'));
    await start($);
    expect(w.files.get(STATE_FILE)).toBe(stateLine('on', LATELY, 'prompt'));
    await end($);
    expect(w.rows.filter((r) => r.level === 'warning').map((r) => r.event)).toContain('state-file-unread');
  });

  const saved = { ...SAVED, since: LATELY };
  const kept = stateLine('off', LATELY, 'command');
  for (const [name, file, deny, warned] of [
    ['no file', undefined, undefined, []],
    ['an older file', stateLine('on', LATELY - 1, 'prompt'), undefined, []],
    ['a file of the same moment', stateLine('on', LATELY, 'prompt'), undefined, []],
    ['a file never changed', stateLine('off', null, null), undefined, []],
    ['an empty file', '', undefined, ['state-file-unread']],
    ['a file that is not JSON', 'on', undefined, ['state-file-unread']],
    ['another version', stateLine('on', T0, 'prompt').replace('"version":1', '"version":2'), undefined, ['state-file-unread']],
    ['on by the model', stateLine('on', T0, 'model'), undefined, ['state-file-unread']],
    ['an unreadable file', stateLine('on', T0, 'prompt'), 'EACCES', ['state-file-unread']],
  ] as const) {
    test(`${name} leaves the saved switch as it is`, async ($, on) => {
      const w = world(on);
      restored(on, saved);
      if (file !== undefined) await w.put(STATE_FILE, file);
      if (deny !== undefined) w.odd.set(STATE_FILE, { deny });
      await start($);
      expect(w.files.get(STATE_FILE)).toBe(kept);
      await end($);
      expect(w.rows.filter((r) => r.level !== 'info').map((r) => r.event)).toEqual([...warned]);
      expect(w.rows.filter((r) => r.event === 'started' || r.event === 'state-recovered').map((r) => r.event)).toEqual(['started']);
    });
  }

  test('with no state file named, a file at the default path is neither read nor touched', { options: { stateFile: '' } }, async ($, on) => {
    const w = world(on);
    restored(on, SAVED);
    await w.put(STATE_FILE, stateLine('on', LATELY, 'prompt'));
    await start($);
    expect(w.readAll.filter((path) => path === STATE_FILE)).toEqual([]);
    expect(w.files.get(STATE_FILE)).toBe(stateLine('on', LATELY, 'prompt'));
    await end($);
    expect(w.rows.filter((r) => r.event === 'started').map((r) => (r.detail as { isOn: boolean }).isOn)).toEqual([false]);
  });
});
