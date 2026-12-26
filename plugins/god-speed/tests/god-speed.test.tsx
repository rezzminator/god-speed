import type { CommandInfo, On } from 'claude-code';
import { describe, expect, mock, type Engine } from 'claude-code/testing';
import { test } from './untimed';
import { linesOf, refuseStray } from './lines';

// Run with `claude plugin test plugins/god-speed`: `on` here sits beneath the plugin and stands for the engine.

const T0 = 1_800_000_000_000;
const TOOL = 'mcp__god-speed__god_speed_off';
const RULING = 'mcp__god-speed__god_speed_ruling';
const ANSWER = 'mcp__god-speed__god_speed_answer';
/** The characters every main chat carries for the tools: name, description and inputSchema JSON of each, together. */
const TOOLS_BUDGET = 3700;
/** A `god_speed_ruling` call: a scope decision that one step reverses, `did` and the pinned `question` as given. */
const rule = (name: string, did: string, question?: string, agentId?: string) => ({ tool: RULING, kind: 'scope', name, asked: `asked for ${name}`, did, undo: 'say so', reversal: 'step', ...(question === undefined ? {} : { question }), ...(agentId === undefined ? {} : { agentId }) });
const RULINGS_FILE = '/home-test/.local/state/god-speed/rulings.sess-1.jsonl';
const AT0 = '2027-01-15T08:00:00.000Z';
const PANE = { plugin: 'god-speed', component: 'Pane', requestId: 'sticky', surface: 'terminal', props: { title: 'Sticky', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const;
const RESET = '[ Reset ]';
const PINNED_HEAD = 'Still on the sticky, waiting on the user; take each off with god_speed_answer once the user answers it:';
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
  const reads: string[] = [];
  const toasts: string[] = [];
  const statuses: (string | undefined)[] = [];
  const tools: string[] = [];
  const specs: { name: string; description: string; inputSchema: unknown }[] = [];
  const prompts: { text: string; context: readonly string[] | undefined }[] = [];
  // Files written, or set by a test, read back with a version a conditional write must match; any other read is the law.
  const versions = new Map<string, number>();
  const version = (path: string): number => versions.get(path) ?? (files.has(path) ? 1 : 0);
  on('fs.read', async (_$, e) => { if (files.has(e.path)) return { value: files.get(e.path) } as never; reads.push(e.path); return { value: LAW_FILE } as never; });
  on('fs.write', async (_$, e) => {
    if (e.ifVersion !== undefined && e.ifVersion !== version(e.path)) return { value: { isSet: false, version: version(e.path) } } as never;
    files.set(e.path, e.text);
    versions.set(e.path, version(e.path) + 1);
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: version(e.path) } } as never;
  });
  on('fs.exists', async (_$, e) => ({ value: files.has(e.path) }) as never);
  on('fs.stat', async (_$, e) => { if (!files.has(e.path)) throw new Error('ENOENT'); return { value: { kind: 'file', size: files.get(e.path)!.length, mtimeMs: 0, isLink: false, version: version(e.path) } } as never; });
  const rows: { level: string; event: string; detail?: unknown }[] = [];
  on('process.run', async (_$, e) => {
    const argv = e.argv as string[];
    if (argv[3] === 'plugin-log') for (let at = 11; at < argv.length; at += 2) { const r = JSON.parse(argv[at]!); rows.push({ level: r.level, event: r.event, ...(r.detail === undefined ? {} : { detail: r.detail }) }); }
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } } as never;
  });
  // `isNameless`: the session id cannot be read, so nothing kept per session can.
  // `isUnbound`: Claude Code has no session bound, as at a start not yet mounted or a chat leaving.
  const session = { isNameless: false, isUnbound: false, isRefusing: false };
  const unbound = { deny: 'no session is bound in this process' };
  on('session.id', async () => (session.isNameless ? { deny: 'no session' } : { value: 'sess-1' }) as never);
  on('session.info', async () => ({ value: { transcriptPath: TRANSCRIPT } }) as never);
  on('ui.toast', async (_$, e) => { toasts.push(e.text ?? ''); return { value: undefined } as never; });
  on('ui.status', async (_$, e) => { statuses.push(e.text); return { value: undefined } as never; });
  const screen: string[] = [];
  const registered: string[] = [];
  const invalidated: string[] = [];
  // The panes up, and each open and close in order.
  const panes = new Set<string>();
  const paneLog: string[] = [];
  on('ui.panes', async () => ({ value: [...panes].map((id) => ({ id, title: 'Sticky', isShown: true, isFocused: false, isPlaced: true })) }) as never);
  on('ui.open', async (_$, e) => { panes.add(e.id); paneLog.push(`open ${e.id} ${e.title ?? ''}`); return { value: { isPlaced: true } } as never; });
  on('ui.close', async (_$, e) => { panes.delete(e.id); paneLog.push(`close ${e.id}`); return { value: undefined } as never; });
  // The prompt box: its draft, and whether it takes a fill.
  const box = { draft: '', isTaking: true };
  on('prompt.read', async () => ({ value: { text: box.draft, cursor: box.draft.length } }) as never);
  on('prompt.fill', async (_$, e) => { if (box.isTaking) box.draft = e.mode === 'append' ? box.draft + e.text : e.text; return { isFilled: box.isTaking } as never; });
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
  on('tool.call', async () => ({ result: 'output: god speed' }) as never);
  on('tool.offer', async () => ({ isOffered: true }));
  on('classic.SessionStart', async () => ({}));
  on('turn.start', async (_$, e) => ({ turnId: e.turnId }));
  on('turn.complete', async () => ({ text: '' }));
  return { clock, files, reads, toasts, statuses, tools, specs, prompts, screen, registered, rows, invalidated, api, looks: () => looks, panes, paneLog, box, session };
}

type World = ReturnType<typeof world>;
const RULE = '─'.repeat(40);
/** A closed row of the pane at 40 columns. */
const closed = (name: string, mark: string) => `▌ ${name}${' '.repeat(40 - 2 - name.length - mark.length)}${mark}`;
const ALL = '[ keep ]  [ undo ]  [ answer ]';
/** An open card's lines for a `rule` ruling, its answers as given. */
const card = (id: number, name: string, did: string, answers: string, question?: string) => [`│ ${name}R${id}`, '│ scope · just now', ...(question === undefined ? [] : [`│ ${question}`]), `│ you askedasked for ${name}`, `│ you got${did}`, '│ to undosay so', `│ ${answers}`];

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

/** The Sticky pane's lines, 40 columns wide, `bodyRows` high. */
async function pane($: Engine, bodyRows: number = PANE.props.scroll.bodyRows): Promise<string[]> {
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, scroll: { offset: 0, bodyRows } } } as never);
  const tree = await ui.drawn();
  await ui.unmount();
  return linesOf(tree);
}

/** Presses a button of the freshly drawn Sticky pane, as the user's click does. */
async function panePress($: Engine, key: string): Promise<void> {
  const ui = await $.ui.mount(PANE as never);
  await ui.drawn();
  await $.ui.press({ plugin: 'god-speed', key });
  await ui.unmount();
}

async function offered($: Engine, tool: string, agentId?: string): Promise<boolean> {
  const out = await $.tool.offer({ tool, provider: { kind: 'plugin', name: 'god-speed' } as never, for: 'list', ...(agentId === undefined ? {} : { agentId }) });
  return out.isOffered;
}

async function band($: Engine, columns = 120, isWorking = false): Promise<string[]> {
  return (await bandNodes($, columns, isWorking)).map((n) => n.text);
}

/** Presses one of the band's buttons on a freshly drawn band, as the user's click does. */
async function press($: Engine, key: 'god-speed-on' | 'god-speed-lift' | 'god-speed-pane'): Promise<void> {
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
    expect(w.tools).toEqual(['god_speed_off', 'god_speed_ruling', 'god_speed_answer']);
    const size = w.specs.reduce((n, t) => n + t.name.length + t.description.length + JSON.stringify(t.inputSchema).length, 0);
    expect({ size, isWithin: size <= TOOLS_BUDGET }).toEqual({ size, isWithin: true });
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
    const held = { level: 'info', event: 'command-name-held', detail: { source: 'user' } }, started = { level: 'info', event: 'started', detail: { isOn: false, rulings: 0, band: 'on', isHeld: true } };
    expect(w.rows).toEqual([held, started, held, started, { level: 'info', event: 'ended', detail: { reason: 'other', isOn: false, rulings: 0 } }]);
  });

  test('a start with no session bound registers nothing and says so once, and the next prompt registers the tools and the command', async ($, on) => {
    const w = world(on);
    w.session.isUnbound = true;
    await start($);
    expect([w.tools, w.registered, w.screen]).toEqual([[], [], []]);
    w.session.isUnbound = false;
    await say($, 'hello');
    await say($, 'again');
    expect(w.tools).toEqual(['god_speed_off', 'god_speed_ruling', 'god_speed_answer']);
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
    expect(await describeCommand($, 'Another plugin', 'acme')).toEqual({ description: DESCRIPTION, argumentHint: '[on|off|status|decisions]', isHidden: false });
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
    expect(await lastContext(w)).toEqual([FRAMING('with this prompt'), LAW]);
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
    expect(await lastContext(w)).toEqual([FRAMING('with this prompt'), LAW]);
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
    expect(await lastContext(w)).toEqual([FRAMING('from the band above the prompt'), LAW]);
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
    expect(await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'export built, 214 tests pass' } as never)).toEqual({ deny: 'No ruling logged since god speed went on: log each ruling you took with god_speed_ruling, a decision of one of its kinds, then end again; if you took none, end with noRulings true.' });
    expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
    expect(await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'export built, 214 tests pass', noRulings: true } as never)).toEqual({ result: 'God speed is off. Write the report now; from the next request on, ask the user at forks again.', text: 'God speed is off. Write the report now; from the next request on, ask the user at forks again.', content: [{ type: 'text', text: 'God speed is off. Write the report now; from the next request on, ask the user at forks again.' }] });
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
    await $.tool.run({ tool: TOOL, status: 'blocked', reason: 'needs the signing key', noRulings: true } as never);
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
      expect(result.context?.map((line) => line.slice(0, 60))).toEqual(["god-speed: a decision of god_speed_ruling's kinds is logged ", 'God speed is on: the user turned it on with this prompt. Its', '# The law\n\nDecide every fork yourself and carry the work to ']);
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
    // The state file is written, never read back: the plugin's one read is its own law file.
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
    expect(await lastContext(w)).toEqual(['God speed is on again: the user turned it on with /god-speed on. Its law, given earlier in this chat, binds until god speed ends.']);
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
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'two');
    expect(await lastContext(w)).toEqual([FRAMING('earlier in this chat'), LAW]);
    w.api.answer = [...SUMMARY, { role: 'user', content: [{ type: 'text', text: `<system-reminder>${LAW}</system-reminder>` }] }];
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'three');
    expect(await lastContext(w)).toEqual(['God speed is still on: its law, given earlier in this chat, still binds.']);
    await say($, 'four');
    expect(await lastContext(w)).toBeUndefined();
    expect(w.looks()).toBe(2);
  });

  test('a refused context read sends the law and logs a warning', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    w.api.answer = { deny: 'no transcript' };
    await $.classic.SessionStart({ source: 'compact' });
    await say($, 'one');
    expect(await lastContext(w)).toEqual([FRAMING('earlier in this chat'), LAW]);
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
    expect(await lastContext(w)).toEqual([FRAMING('with this prompt'), LAW]);
    expect(w.looks()).toBe(1);
    await $.tool.run({ tool: TOOL, status: 'lifted', reason: 'user said stop' } as never);
    await $.classic.SessionStart({ source: 'compact' });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed', context: ['God speed is off. Ask the user at forks.'] });
    await say($, 'one');
    expect(await lastContext(w)).toBeUndefined();
    expect(w.looks()).toBe(1);
  });

  test('the first tool result of a run with no ruling logged carries the reminder, once, and again in a new run', async ($, on) => {
    const w = world(on);
    const REMIND = "god-speed: a decision of god_speed_ruling's kinds is logged when you settle it, before the call that carries it out.";
    const REPLY = { result: 'output: god speed' };
    await start($);
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual(REPLY);
    await say($, 'god speed');
    expect(await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' } as never)).toEqual(REPLY);
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ ...REPLY, context: [REMIND] });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual(REPLY);
    await command($, 'off');
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    await w.clock.advance(60_000);
    await say($, 'god speed');
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ ...REPLY, context: [REMIND] });
    await command($, 'off');
    await w.clock.advance(60_000);
    await say($, 'god speed');
    await $.tool.run(rule('Port choice', 'served it on 8080') as never);
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual(REPLY);
    expect(w.tools.length).toBe(3);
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
  test('every tool is offered to the main chat from its first request, god speed on or off, and never to a sub-agent', async ($, on) => {
    world(on);
    await start($);
    expect([await offered($, TOOL), await offered($, RULING), await offered($, ANSWER)]).toEqual([true, true, true]);
    expect([await offered($, TOOL, 'a1'), await offered($, RULING, 'a1'), await offered($, ANSWER, 'a1')]).toEqual([false, false, false]);
    await command($, 'on');
    expect([await offered($, TOOL), await offered($, RULING), await offered($, ANSWER)]).toEqual([true, true, true]);
    expect([await offered($, TOOL, 'a1'), await offered($, RULING, 'a1'), await offered($, ANSWER, 'a1')]).toEqual([false, false, false]);
    await command($, 'off');
    expect([await offered($, TOOL), await offered($, RULING), await offered($, ANSWER)]).toEqual([true, true, true]);
  });

  test('a main-chat question call under god speed is refused; off, or from a sub-agent, it runs', async ($, on) => {
    world(on);
    await start($);
    const ask = { tool: 'AskUserQuestion', questions: [{ question: 'Which port?' }] };
    expect(await $.tool.call(ask as never)).toEqual({ result: 'output: god speed' });
    await say($, 'god speed');
    expect(await $.tool.call(ask as never)).toEqual({ deny: "God speed is on: decide this yourself. A ruling, one of god_speed_ruling's kinds, is logged there, the question in its question field when the user reserved the call or the ruling is rework or never; craft is decided silently." });
    expect(await $.tool.call({ ...ask, agentId: 'a1' } as never)).toEqual({ result: 'output: god speed' });
  });

  test('a ruling with a question pins it into a pane it opens unasked, the answer logs the verdict, and the end lists the run', async ($, on) => {
    const w = world(on);
    await start($);
    expect(w.paneLog).toEqual([]);
    await say($, 'god speed');
    const pinned = "Logged R1 and pinned it as S1 for the user's answer; 1 on the sticky.";
    expect(await $.tool.run(rule('Route flag', 'kept it behind a flag', 'Keep the old route?') as never)).toEqual({ result: pinned, text: pinned, content: [{ type: 'text', text: pinned }] });
    expect(w.paneLog).toEqual(['open sticky Sticky']);
    expect(w.invalidated.filter((event) => event === 'ui.render')).toEqual(['ui.render']);
    expect((await $.tool.run(rule('Signing key', 'built unsigned', 'The signing key is missing: send it?') as never)).result).toBe("Logged R2 and pinned it as S2 for the user's answer; 2 on the sticky.");
    expect(w.paneLog).toEqual(['open sticky Sticky']);
    expect(await pane($)).toEqual([
      '2 need you', RULE, ...card(2, 'Signing key', 'built unsigned', ALL, 'The signing key is missing: send it?'), ...card(1, 'Route flag', 'kept it behind a flag', ALL, 'Keep the old route?'), RESET,
    ]);
    expect(await band($, 140)).toEqual(['  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'on <1m', ' · ', '2 need you', ' · ', '1 request', ' · ', 'decides every fork, never asks', '  ', '[lift]']);
    expect(await $.tool.run({ tool: ANSWER, id: 7, outcome: 'x' } as never)).toEqual({ deny: 'S7 is not on the sticky; open: S1, S2.' });
    expect((await $.tool.run({ tool: ANSWER, id: 1, outcome: 'user said drop it: removed the route', verdict: 'flipped' } as never)).result).toBe('Took S1 off; 1 on the sticky. R1 flipped by the user.');
    expect((await $.tool.run(rule('Port choice', 'Port 8080.', undefined) as never)).result).toBe('Logged R3; 3 rulings (2 live).');
    expect(w.files.get(RULINGS_FILE)).toBe([
      `{"at":"${AT0}","id":1,"kind":"scope","name":"Route flag","asked":"asked for Route flag","did":"kept it behind a flag","undo":"say so","reversal":"step","sticky":1}`,
      `{"at":"${AT0}","id":2,"kind":"scope","name":"Signing key","asked":"asked for Signing key","did":"built unsigned","undo":"say so","reversal":"step","sticky":2}`,
      `{"at":"${AT0}","kind":"answer","ruling":1,"verdict":"flipped","outcome":"user said drop it: removed the route"}`,
      `{"at":"${AT0}","id":3,"kind":"scope","name":"Port choice","asked":"asked for Port choice","did":"Port 8080.","undo":"say so","reversal":"step"}`,
    ].join('\n') + '\n');
    expect(await pane($)).toEqual([
      '1 needs you · 1 to review', RULE, ...card(2, 'Signing key', 'built unsigned', ALL, 'The signing key is missing: send it?'), closed('Port choice', 'scope'), '  Port 8080.', '▸ 1 settled', RESET,
    ]);
    const report = [
      'God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.',
      '- R3 scope · Port choice: Port 8080. (undo: say so)',
      '- R2 scope · Signing key: built unsigned (undo: say so) (pinned as S2: The signing key is missing: send it?)',
      '- R1 scope · Route flag: kept it behind a flag (undo: say so)',
    ].join('\n');
    expect((await $.tool.run({ tool: TOOL, status: 'blocked', reason: 'needs the signing key' } as never)).result).toBe(report);
    expect((await $.tool.run({ tool: ANSWER, id: 2, outcome: 'user sent the key: signed it', verdict: 'flipped' } as never)).result).toBe('Took S2 off; the sticky is empty. R2 flipped by the user.');
    expect(w.paneLog).toEqual(['open sticky Sticky']);
  });

  test('the end lists only the rulings logged since god speed last went on, with older items still pinned', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Old pin', 'went with A', 'A or B?') as never);
    await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never);
    await w.clock.advance(60_000);
    await say($, 'next task, god speed');
    expect(await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never)).toEqual({ deny: 'No ruling logged since god speed went on: log each ruling you took with god_speed_ruling, a decision of one of its kinds, then end again; if you took none, end with noRulings true.' });
    await $.tool.run(rule('New one', 'went with C', undefined) as never);
    expect((await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never)).result).toBe(['God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.', '- R2 scope · New one: went with C (undo: say so)', '- S1 · question: A or B? (meanwhile: went with A; undo: say so)'].join('\n'));
  });

  test('a decision logged with god speed off stays out of the end list of a later run, its pinned question in it', async ($, on) => {
    const w = world(on);
    await start($);
    await $.tool.run(rule('Off pick', 'went with A') as never);
    await $.tool.run(rule('Off pin', 'went with B', 'B or C?') as never);
    await w.clock.advance(60_000);
    await say($, 'god speed');
    expect(await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never)).toEqual({ deny: 'No ruling logged since god speed went on: log each ruling you took with god_speed_ruling, a decision of one of its kinds, then end again; if you took none, end with noRulings true.' });
    expect((await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done', noRulings: true } as never)).result).toBe(['God speed is off. Write the report now, leading with these rulings and pinned questions; from the next request on, ask the user at forks again.', '- S1 · question: B or C? (meanwhile: went with B; undo: say so)'].join('\n'));
  });

  test('the ruling tool: accepted while off, appended to the session file a start reads back, lines that do not parse skipped', async ($, on) => {
    const w = world(on);
    const old = '{"at":"2026-12-12T10:04:00Z","id":5,"kind":"ruling","text":"Kept the window.","flip":"delete compact.window"}';
    w.files.set(RULINGS_FILE, `${old}\nnot json\n{"at":"x","kind":"ruling"`);
    await start($);
    // One ruling in the log opens the pane with god speed off.
    expect(w.paneLog).toEqual(['open sticky Sticky']);
    // Off, a ruling is logged and pinned like on, the switch stays off, the user is still asked and nothing reminds.
    expect((await $.tool.run(rule('Port choice', 'Port 8080.') as never)).result).toBe('Logged R6; 2 rulings (2 live).');
    expect((await $.tool.run(rule('Route flag', 'kept it behind a flag', 'Keep the old route?') as never)).result).toBe("Logged R7 and pinned it as S1 for the user's answer; 1 on the sticky.");
    expect(await pane($)).toEqual(['1 needs you · 2 to review', RULE, ...card(7, 'Route flag', 'kept it behind a flag', ALL, 'Keep the old route?'), closed('Port choice', 'scope'), '  Port 8080.', RULE, closed('Kept the window.', 'note'), '  Kept the window.', RULE, '[ keep all 2 ]', RESET]);
    expect((await command($, 'status')).text).toBe('God speed is off.');
    expect(await $.tool.call({ tool: 'AskUserQuestion', questions: [{ question: 'Which port?' }] } as never)).toEqual({ result: 'output: god speed' });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed' });
    expect(await band($)).toEqual([]);
    w.panes.clear();
    expect(await band($, 120)).toEqual(['', '↯ god speed · ', '1 needs you · 2 to review', ' · press to open']);
    expect((await command($, 'decisions')).text).toBe('1 needs you · 2 to review, in the Sticky pane.');
    expect((await $.tool.run({ tool: ANSWER, id: 1, outcome: 'user keeps it', verdict: 'kept' } as never)).result).toBe('Took S1 off; the sticky is empty. R7 kept.');
    await panePress($, 'pane:R6');
    await panePress($, 'pane:undo:R6');
    await say($, w.box.draft);
    w.panes.clear();
    expect(await band($, 120)).toEqual(['', '↯ god speed · ', '1 to review', ' · press to open']);
    await press($, 'god-speed-pane');
    await panePress($, 'pane:R5');
    await panePress($, 'pane:keep:R5');
    w.panes.clear();
    expect(await band($, 120)).toEqual([]);
    await command($, 'on');
    expect(await $.tool.run(rule('n', 'x', undefined, 'a1') as never)).toEqual({ deny: 'Only the main chat logs rulings; return the ruling to your parent instead.' });
    expect((await $.tool.run(rule('Port choice', 'Port 8080.', undefined) as never)).result).toBe('Logged R8; 4 rulings (1 live).');
    expect(w.files.get(RULINGS_FILE)!.split('\n').filter((line) => line.includes('"id":6,') || line.includes('"id":8,'))).toEqual([`{"at":"${AT0}","id":6,"kind":"scope","name":"Port choice","asked":"asked for Port choice","did":"Port 8080.","undo":"say so","reversal":"step"}`, `{"at":"${AT0}","id":8,"kind":"scope","name":"Port choice","asked":"asked for Port choice","did":"Port 8080.","undo":"say so","reversal":"step"}`]);
    expect(w.files.get(RULINGS_FILE)!.startsWith(`${old}\nnot json\n{"at":"x","kind":"ruling"\n`)).toBe(true);
    // The pane is up, so a start opens nothing more.
    w.paneLog.length = 0;
    await $.classic.SessionStart({ source: 'clear' });
    expect(w.paneLog).toEqual([]);
    await end($);
    expect(w.rows.filter((r) => r.event === 'rulings-lines-skipped')).toEqual([{ level: 'warning', event: 'rulings-lines-skipped', detail: { path: RULINGS_FILE, skipped: 2 } }]);
  });

  test('one ruling logged opens the pane with no item pinned', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    expect(w.paneLog).toEqual([]);
    await $.tool.run(rule('Port choice', 'Port 8080.', undefined) as never);
    expect(w.paneLog).toEqual(['open sticky Sticky']);
    expect(await pane($)).toEqual(['1 to review', RULE, closed('Port choice', 'scope'), '  Port 8080.', RESET]);
  });

  test('a pinned item is answered with god speed off, never by a sub-agent', async ($, on) => {
    const w = world(on);
    await start($);
    await command($, 'on');
    await $.tool.run(rule('Port choice', '8080', 'Which port?') as never);
    const refusal = { deny: 'Only the main chat keeps the sticky; return the question to your parent instead.' };
    await $.tool.run({ tool: TOOL, status: 'lifted', reason: 'user said stop' } as never);
    expect(await band($, 120)).toEqual(['', '  ░▒▓', ' ↯ GOD SPEED ', '▓▒░', ' ', 'off', ' · ', 'lifted on your word just now', ' · ', '1 needs you', ' · ', 'user said stop']);
    expect(w.paneLog).toEqual(['open sticky Sticky']);
    expect((await $.tool.run({ tool: ANSWER, id: 1, outcome: 'user said 8080', verdict: 'kept' } as never)).result).toBe('Took S1 off; the sticky is empty. R1 kept.');
  });

  test('a start with items on the sticky reopens its pane; an empty one opens nothing', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Deploy waits', 'built, not deployed', 'Deploy now?') as never);
    w.panes.clear();
    await start($);
    expect(w.paneLog).toEqual(['open sticky Sticky', 'open sticky Sticky']);
    await start($);
    expect(w.paneLog).toEqual(['open sticky Sticky', 'open sticky Sticky']);
  });

  test('a main-chat resume reopens the pane while items wait; a start with nothing logged closes the pane /clear left up', async ($, on) => {
    const w = world(on);
    await start($);
    w.panes.add('sticky');
    await $.classic.SessionStart({ source: 'clear' });
    expect(w.paneLog).toEqual(['close sticky']);
    await say($, 'god speed');
    await $.tool.run(rule('Deploy waits', 'built, not deployed', 'Deploy now?') as never);
    w.panes.clear();
    await $.classic.SessionStart({ source: 'compact', agent_id: 'a1' });
    expect(w.paneLog).toEqual(['close sticky', 'open sticky Sticky']);
    await $.classic.SessionStart({ source: 'resume' });
    expect(w.paneLog).toEqual(['close sticky', 'open sticky Sticky', 'open sticky Sticky']);
    await $.tool.run({ tool: ANSWER, id: 1, outcome: 'user deployed', verdict: 'kept' } as never);
    await $.classic.SessionStart({ source: 'resume' });
    expect(w.paneLog).toEqual(['close sticky', 'open sticky Sticky', 'open sticky Sticky']);
  });

  test('a pane drawn before any start, as after a plugin reload, reads the rulings from their file', async ($, on) => {
    const w = world(on);
    w.files.set(RULINGS_FILE, `{"at":"${AT0}","id":1,"kind":"scope","name":"Route flag","asked":"asked for Route flag","did":"kept it behind a flag","undo":"say so","reversal":"step"}\n`);
    expect(await band($, 120)).toEqual(['', '↯ god speed · ', '1 to review', ' · press to open']);
    expect(await pane($)).toEqual(['1 to review', RULE, closed('Route flag', 'scope'), '  kept it behind a flag', RESET]);
  });

  test('a band drawn before the start read the options leaves a ruling in the folder of the state file they name', async ($, on) => {
    const w = world(on, { GOD_SPEED_STATE_FILE: '/run-test/state.json' });
    expect(await band($, 120)).toEqual([]);
    await start($);
    await $.tool.run(rule('Route flag', 'kept it behind a flag') as never);
    expect([...w.files.keys()].filter((path) => path.includes('rulings'))).toEqual(['/run-test/rulings.sess-1.jsonl']);
  });

  test('after a main-chat compaction the owed line lists what is still on the sticky and the live rulings', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Route flag', 'kept it behind a flag', 'Keep the old route?') as never);
    await $.tool.run(rule('Port choice', 'Port 8080.', undefined) as never);
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed' });
    w.api.answer = [...SUMMARY, { role: 'user', content: [{ type: 'text', text: LAW }] }];
    await $.classic.SessionStart({ source: 'compact' });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed', context: ['God speed is still on: its law, given earlier in this chat, still binds.', `${PINNED_HEAD}\n- S1 · question: Keep the old route? (meanwhile: kept it behind a flag; undo: say so)`, 'Rulings you took for the user that still stand; each holds until the user reverses it:\n- R2 scope · Port choice: Port 8080. (undo: say so)'] });
    await say($, 'next');
    expect(await lastContext(w)).toBeUndefined();
  });

  const rowsOf = (w: World, ...events: string[]) => w.rows.filter((r) => events.includes(r.event)).map((r) => [r.level, r.event, r.detail]);

  test('a folded row and its opened card draw, with the peek line and without', async ($, on) => {
    world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Port choice', 'the server listens on 8080 and not on 80') as never);
    const head = ['1 to review', RULE], title = closed('Port choice', 'scope');
    const opened = [...head, ...card(1, 'Port choice', 'the server listens on 8080 and not on 80', '[ keep ]  [ undo ]  [ dismiss ]'), RESET];
    for (const [bodyRows, folded] of [[20, [...head, title, '  the server listens on 8080 and not on 80']], [1, [...head, title]]] as const) {
      expect(await pane($, bodyRows)).toEqual([...folded, RESET]);
      await panePress($, 'pane:R1');
      expect(await pane($, bodyRows)).toEqual(opened);
      await panePress($, 'pane:R1');
    }
  });

  test('a press keeps a decision, takes its question off, tells the model once and logs all of it', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Route flag', 'kept it behind a flag', 'Keep the old route?') as never);
    // A second press lands on the card as it was drawn before the first.
    const ui = await $.ui.mount(PANE as never);
    await ui.drawn();
    await Promise.all([$.ui.press({ plugin: 'god-speed', key: 'pane:keep:R1' }), $.ui.press({ plugin: 'god-speed', key: 'pane:keep:R1' })]);
    await ui.unmount();
    expect(w.files.get(RULINGS_FILE)!.split('\n')[1]).toBe(`{"at":"${AT0}","kind":"answer","ruling":1,"verdict":"kept","outcome":"kept by the user"}`);
    expect(await pane($)).toEqual(['Nothing waits on you', RULE, '▸ 1 settled', RESET]);
    const note = 'The user kept your ruling on S1 (R1, Route flag) themselves: logged and off the sticky, so call no god_speed_answer for it.';
    await say($, 'next');
    expect(await lastContext(w)).toEqual([note]);
    await say($, 'and next');
    expect(await lastContext(w)).toBeUndefined();
    await panePress($, 'pane:settled');
    expect(await pane($)).toEqual(['Nothing waits on you', RULE, '▾ 1 settled', closed('Route flag', '✓ kept'), RESET]);
    await end($);
    expect(rowsOf(w, 'ruling-logged', 'ruling-answered', 'press-idle', 'fold', 'card-press-failed')).toEqual([
      ['info', 'ruling-logged', { ruling: 1, kind: 'scope', reversal: 'step', name: 'Route flag', did: 'kept it behind a flag', sticky: 1, question: 'Keep the old route?' }],
      ['info', 'press-idle', { do: 'keep', ids: [1] }],
      ['info', 'ruling-answered', { ruling: 1, verdict: 'kept', by: 'press', was: 'live', sticky: 1 }],
      ['debug', 'fold', undefined],
    ]);
  });

  test('an undo press only fills the prompt; the prompt the user sends undoes the decision', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Route flag', 'kept it behind a flag', 'Keep the old route?') as never);
    w.box.draft = 'thanks';
    await panePress($, 'pane:undo:R1');
    await panePress($, 'pane:undo:R1');
    expect(w.box.draft).toBe('thanks\nUndo "Route flag" (R1): say so');
    expect((await pane($))[0]).toBe('1 needs you');
    await say($, 'never mind');
    expect((await pane($))[0]).toBe('1 needs you');
    await say($, w.box.draft);
    expect(await lastContext(w)).toEqual(['The user reversed your ruling on S1 (R1, Route flag) themselves: logged and off the sticky, so call no god_speed_answer for it.']);
    expect((await pane($))[0]).toBe('Nothing waits on you');
    await end($);
    expect(rowsOf(w, 'prompt-filled', 'ruling-answered')).toEqual([
      ['info', 'prompt-filled', { do: 'undo', id: 1, wasThere: false }],
      ['info', 'prompt-filled', { do: 'undo', id: 1, wasThere: true }],
      ['info', 'ruling-answered', { ruling: 1, verdict: 'flipped', by: 'prompt', was: 'live', sticky: 1 }],
    ]);
  });

  test('an undo sent over a running turn counts once it is taken in', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Port choice', 'Port 8080.') as never);
    const words = 'Undo "Port choice" (R1): say so';
    w.files.set(TRANSCRIPT, `${queueRecord('enqueue', T0, words)}\n`);
    await $.prompt.submit({ text: words, wait: false, turnId: 't1', origin: { kind: 'composer' } } as never);
    expect((await pane($))[0]).toBe('1 to review');
    w.files.set(TRANSCRIPT, `${queueRecord('enqueue', T0, words)}\n${queueRecord('remove', T0 + 1, words)}\n`);
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    expect((await pane($))[0]).toBe('Nothing waits on you');
  });

  test('an answer press starts the answer in the prompt; a prompt that takes no text gives the words', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Port choice', '8080', 'Which port?') as never);
    await panePress($, 'pane:answer:S1');
    expect(w.box.draft).toBe('About "Port choice" (S1): ');
    w.box.draft = '';
    w.box.isTaking = false;
    await panePress($, 'pane:answer:S1');
    expect(w.toasts.slice(1)).toEqual(['Type your answer at the end of your prompt, then Enter', 'The prompt took no text. Type it yourself: About "Port choice" (S1): ']);
    await end($);
    expect(rowsOf(w, 'prompt-filled', 'prompt-fill-refused')).toEqual([
      ['info', 'prompt-filled', { do: 'answer', item: 1, wasThere: false }],
      ['warning', 'prompt-fill-refused', { do: 'answer', item: 1, wasThere: false }],
    ]);
  });

  test('a call of the tools is a readable row, its result block empty; another tool keeps its own', async ($, on) => {
    world(on);
    on('ui.render', async () => ({ type: 'Text', props: {}, children: ['the engine row'] }) as never);
    await start($);
    await say($, 'god speed');
    const input = rule('Port choice', 'Port 8080.'), output = (await $.tool.run(input as never)).result;
    const drawRow = async (component: 'ToolUse' | 'ToolResult', tool: string): Promise<unknown> => {
      const ui = await $.ui.mount({ plugin: 'claude-code', component, requestId: 'c1', surface: 'terminal', viewport: { columns: 80, rows: 30 }, props: { tool_use_id: 'c1', tool, input, output, isErrored: false } } as never);
      const tree = await ui.drawn();
      await ui.unmount();
      return tree;
    };
    expect(linesOf(await drawRow('ToolUse', RULING))).toEqual(['● Decided for you · Port choice', '  ⎿  Port 8080.']);
    expect((await drawRow('ToolResult', RULING) as { props: unknown }).props).toEqual({ display: 'none' });
    expect(linesOf(await drawRow('ToolUse', 'Bash'))).toEqual(['the engine row']);
  });

  test('/god-speed decisions and the waiting row open the pane the user closed', async ($, on) => {
    const w = world(on);
    await start($);
    expect((await command($, 'decisions')).text).toBe('No decision logged in this chat.');
    expect(w.paneLog).toEqual([]);
    await command($, 'on');
    await $.tool.run(rule('Port choice', '8080', 'Which port?') as never);
    await command($, 'off');
    expect(await band($)).toEqual([]);
    w.panes.clear();
    expect(await band($)).toEqual(['', '↯ god speed · ', '1 needs you', ' · press to open']);
    await press($, 'god-speed-pane');
    w.panes.clear();
    expect((await command($, 'decisions')).text).toBe('1 needs you, in the Sticky pane.');
    expect(w.paneLog).toEqual(['open sticky Sticky', 'open sticky Sticky', 'open sticky Sticky']);
    await end($);
    expect(rowsOf(w, 'pane-opened', 'command').map(([, event, detail]) => [event, (detail as { args?: string }).args ?? detail])).toEqual([
      ['command', 'decisions'], ['command', 'on'], ['pane-opened', { pinned: 1, rulings: 0 }], ['command', 'off'], ['pane-opened', { pinned: 1, rulings: 1 }], ['pane-opened', { pinned: 1, rulings: 1 }], ['command', 'decisions'],
    ]);
  });

  test('what a call is refused for is a log row', async ($, on) => {
    const w = world(on);
    await start($);
    await $.tool.run(rule('n', 'x', undefined, 'a1') as never);
    await $.tool.run({ tool: ANSWER, id: 7, outcome: 'x' } as never);
    await $.tool.run({ tool: TOOL, reason: 'x' } as never);
    await $.tool.call({ tool: 'Skill', skill: 'god-speed' } as never);
    await command($, 'on');
    await $.tool.call({ tool: 'AskUserQuestion', questions: [{ question: 'A or B?' }] } as never);
    await end($);
    expect(w.rows.filter((r) => r.event.endsWith('-refused')).map((r) => [r.level, r.event, r.detail])).toEqual([
      ['info', 'ruling-refused', { kind: 'scope', name: 'n', agentId: 'a1' }], ['info', 'answer-refused', { id: 7 }], ['info', 'off-refused', {}], ['info', 'skill-refused', {}], ['info', 'question-refused', { questions: [{ question: 'A or B?' }] }],
    ]);
  });

  test('a drawing that breaks is logged once, however often it is drawn', async ($, on) => {
    const w = world(on);
    await start($);
    w.session.isNameless = true;
    for (let i = 0; i < 2; i += 1) await pane($).catch(() => undefined);
    w.session.isNameless = false;
    await end($);
    expect(w.rows.filter((r) => r.event === 'draw-failed').map((r) => [r.level, r.detail])).toEqual([['warning', { error: 'HooksError: god-speed: $.session.id: no session' }]]);
  });

  const NOTE = (went: string, stands = true) => `The user pressed Reset and cleared the board: ${went} went. Do not log them again or list them in your report.${stands ? ' A cleared question was withdrawn without an answer, so the choice you made meanwhile stands.' : ''} Log only new decisions from here.`;
  const reset = async ($: Engine) => { await panePress($, 'pane:reset'); await panePress($, 'pane:reset'); };
  const SEEDED = `{"at":"${AT0}","id":1,"kind":"scope","name":"Route flag","asked":"a","did":"d","undo":"u","reversal":"step"}\n`;

  test('Reset pressed twice empties the board; the next prompt says so once, the one after does not', async ($, on) => {
    const w = world(on);
    await start($);
    await say($, 'god speed');
    await $.tool.run(rule('Port choice', 'Port 8080.') as never);
    await $.tool.run(rule('Route flag', 'kept it behind a flag', 'Keep the old route?') as never);
    await panePress($, 'pane:reset');
    expect((await pane($)).at(-1)).toBe('[ Clear all? press again ]');
    await panePress($, 'pane:reset');
    expect(await pane($)).toEqual(['Nothing on the sticky.']);
    expect(w.paneLog).toEqual(['open sticky Sticky', 'close sticky']);
    expect((await band($)).join('')).not.toContain('to review');
    expect((await command($, 'decisions')).text).toBe('No decision logged in this chat.');
    expect((await command($, 'status')).text).toBe('God speed is on: for <1m, 1 request.');
    expect(await $.tool.run({ tool: ANSWER, id: 1, outcome: 'x', verdict: 'kept' } as never)).toEqual({ deny: 'S1 was cleared by the user with Reset, so there is nothing to take off: it was withdrawn without an answer and the choice you made meanwhile stands.' });
    await say($, 'next');
    expect(await lastContext(w)).toEqual([NOTE('2 rulings (R1, R2) and 1 pinned question (S1)')]);
    await say($, 'and next');
    expect(await lastContext(w)).toBeUndefined();
    w.api.answer = [...SUMMARY, { role: 'user', content: [{ type: 'text', text: LAW }] }];
    await $.classic.SessionStart({ source: 'compact' });
    expect(await $.tool.call({ tool: 'Bash', command: 'ls' } as never)).toEqual({ result: 'output: god speed', context: ['God speed is still on: its law, given earlier in this chat, still binds.'] });
    expect((await $.tool.run({ tool: TOOL, status: 'resolved', reason: 'done' } as never)).result).toBe('God speed is off. Write the report now; from the next request on, ask the user at forks again.');
    expect((await $.tool.run(rule('Later', 'went on', 'And then?') as never)).result).toBe("Logged R3 and pinned it as S2 for the user's answer; 1 on the sticky.");
    await end($);
    expect(rowsOf(w, 'board-reset')).toEqual([['info', 'board-reset', { rulings: 2, items: 1 }]]);
  });

  test('one press on Reset never clears: it disarms after five seconds, on any other press and when the board changes', async ($, on) => {
    const w = world(on);
    await start($);
    await $.tool.run(rule('Port choice', 'Port 8080.') as never);
    const last = async () => (await pane($)).at(-1);
    await panePress($, 'pane:reset');
    await w.clock.advance(4999);
    expect(await last()).toBe('[ Clear all? press again ]');
    await w.clock.advance(1);
    expect(await last()).toBe(RESET);
    await panePress($, 'pane:reset');
    await panePress($, 'pane:R1');
    expect(await last()).toBe(RESET);
    await panePress($, 'pane:reset');
    await $.tool.run(rule('Log format', 'JSON lines.') as never);
    expect(await last()).toBe(RESET);
    await panePress($, 'pane:reset');
    expect((await pane($))[0]).toBe('2 to review');
    await panePress($, 'pane:reset');
    expect(await pane($)).toEqual(['Nothing on the sticky.']);
  });

  test('the note survives a reload, merges two resets and reaches only a prompt of the user', async ($, on) => {
    const w = world(on);
    w.files.set(RULINGS_FILE, `${SEEDED}{"at":"${AT0}","kind":"reset","rulings":[1],"items":[]}\n`);
    await start($);
    expect(w.paneLog).toEqual([]);
    await $.tool.run(rule('Port choice', 'Port 8080.') as never);
    await reset($);
    await say($, 'a notification', 'task-notification');
    expect(await lastContext(w)).toBeUndefined();
    await say($, 'next');
    expect(await lastContext(w)).toEqual([NOTE('2 rulings (R1, R2)', false)]);
    await say($, 'and next');
    expect(await lastContext(w)).toBeUndefined();
  });

  test('a prompt typed over a turn carries the note; pulled back, the next one carries it again', async ($, on) => {
    const w = world(on);
    await start($);
    await $.tool.run(rule('Port choice', 'Port 8080.') as never);
    await reset($);
    const note = NOTE('1 ruling (R1)', false);
    const queued = (text: string) => $.prompt.submit({ text, wait: false, turnId: 't1', origin: { kind: 'composer' } } as never);
    w.files.set(TRANSCRIPT, `${queueRecord('enqueue', T0, 'one')}\n`);
    await queued('one');
    expect(await lastContext(w)).toEqual([note]);
    w.files.set(TRANSCRIPT, `${queueRecord('enqueue', T0, 'one')}\n${queueRecord('popAll', T0 + 1, 'one')}\n`);
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    w.files.set(TRANSCRIPT, `${queueRecord('enqueue', T0, 'two')}\n`);
    await queued('two');
    expect(await lastContext(w)).toEqual([note]);
    w.files.set(TRANSCRIPT, `${queueRecord('enqueue', T0, 'two')}\n${queueRecord('remove', T0 + 1, 'two')}\n`);
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never);
    await say($, 'three');
    expect(await lastContext(w)).toBeUndefined();
  });
});
