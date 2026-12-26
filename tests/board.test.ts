import { describe, expect, it } from 'vitest';
import { BOARD_MAX_BYTES, boardCallNamed, boardFilePath, boardOversized, boardPaneAllowed, boardReminder, boardText, boardUnreadable, type BoardPace } from '../plugins/god-speed/src/board';
import { OFF, switchOff, switchOn, type GodSpeed } from '../plugins/god-speed/src/switch';

const T = 1_800_000_000_000, MIN = 60_000;
const PATH = '/h/gs/board.s1.md';
const ON: GodSpeed = { ...switchOn(OFF, 'prompt', T), told: 'on', board: PATH };

describe('board', () => {
  it.each([
    ['~/.local/state/god-speed/state.json', '/h/.local/state/god-speed/board.s1.md'],
    ['/var/gs/line', '/var/gs/board.s1.md'],
    ['', '/h/default/board.s1.md'],
    ['rel/state.json', '/w/p/rel/board.s1.md'],
    ['./state.json', '/w/p/board.s1.md'],
    ['state.json', '/w/p/board.s1.md'],
    ['C:/gs/state.json', 'C:/gs/board.s1.md'],
    ['C:\\gs\\state.json', 'C:\\gs\\board.s1.md'],
  ])('beside the state file %j it is %s', (stateFile, path) => {
    expect(boardFilePath(stateFile, '~/default/state.json', 's1', '/h/', '/w/p')).toBe(path);
  });

  it.each([
    ['Write', { file_path: PATH }, undefined, true],
    ['Read', { file_path: PATH }, undefined, true],
    ['Edit', { file_path: PATH }, undefined, true],
    ['Write', { file_path: PATH }, 'a1', false],
    ['Bash', { file_path: PATH }, undefined, false],
    ['Bash', { command: `cat > ${PATH}` }, undefined, false],
    ['NotebookEdit', { file_path: PATH }, undefined, false],
    ['Write', { file_path: '/h/gs/board.s2.md' }, undefined, false],
    ['Write', { file_path: '/h/gs/state.s1.json' }, undefined, false],
    ['Write', { file_path: `${PATH}.bak` }, undefined, false],
    ['Write', { file_path: `${PATH}/../../x` }, undefined, false],
    ['Write', { file_path: '/h/gs/../gs/board.s1.md' }, undefined, false],
    ['Write', { file_path: [PATH] }, undefined, false],
    ['Write', {}, undefined, false],
    ['Write', null, undefined, false],
    ['Write', PATH, undefined, false],
  ])('%s of %j from loop %s is the board: %s', (tool, input, agentId, isBoard) => {
    expect(boardCallNamed({ tool, input, ...(agentId === undefined ? {} : { agentId }) }, PATH)).toBe(isBoard);
  });

  it.each([
    ['# A\r\n\r\n- b\rc\n', { kind: 'text', text: '# A\n\n- b\nc' }],
    ['\ufeff# A\tb\u001b[31m\u0000\u009b', { kind: 'text', text: '# A\tb[31m' }],
    ['', { kind: 'absent' }],
    [' \n\t\n', { kind: 'absent' }],
    ['\u0000\u0007', { kind: 'absent' }],
  ])('draws %j as %j', (raw, board) => {
    expect(boardText(raw)).toEqual(board);
  });

  it('says in one line why it shows no board', () => {
    expect(boardOversized(PATH, BOARD_MAX_BYTES + 1)).toEqual({ kind: 'fault', event: 'board-oversized', line: `The board is too large to show: 65 KB, over 64 KB. It is at ${PATH}` });
    expect(boardUnreadable(PATH, 'EACCES')).toEqual({ kind: 'fault', event: 'board-unreadable', line: `The board could not be read (EACCES). It is at ${PATH}` });
  });

  it.each([
    ['never closed, a start', ON, null, false, true],
    ['closed in this run, a change', ON, T + 1, true, false],
    ['closed as the run began, a change', ON, T, true, false],
    ['closed before this run, a change', ON, T - 1, true, true],
    ['closed before this run, a start', ON, T - 1, false, false],
    ['closed, god speed off, a change', switchOff(ON, 'model', T + 5), T + 1, true, false],
  ] as const)('the pane may open: %s', (_name, s, paneClosedAt, isChange, allowed) => {
    expect(boardPaneAllowed({ ...s, paneClosedAt }, isChange)).toBe(allowed);
  });

  const FIRST = `god-speed: write the board ${PATH} now: the goal, where the work stands, what comes next.`;
  const NONE = `god-speed: this run still has no board: write ${PATH}`;
  const STILL = (minutes: number) => `god-speed: the board has stood still for ${minutes} min. Where a line on it is no longer true, or something done or decided is missing, rewrite it whole: ${PATH}`;
  const pace = (changedAt: number | null, remindedAt: number | null, steps: number): BoardPace => ({ changedAt, remindedAt, steps });
  it.each([
    ['a run\'s third result, no board', ON, pace(null, null, 3), 1000, FIRST],
    ['a run\'s second result, no board', ON, pace(null, null, 2), 1000, null],
    ['a board of an earlier run', ON, pace(T - 1, T - 1, 3), 1000, FIRST],
    ['written as the run began', ON, pace(T, null, 3), 1000, null],
    ['reminded, four results', ON, pace(null, T + 1000, 4), MIN + 1000, null],
    ['reminded, five results, still none', ON, pace(null, T + 1000, 5), MIN + 1000, NONE],
    ['five results a tick short of a minute', ON, pace(T, null, 5), MIN - 1, null],
    ['five results at a minute', ON, pace(T, null, 5), MIN, STILL(1)],
    ['four results at a minute', ON, pace(T, null, 4), MIN, null],
    ['one result a tick short of ten minutes', ON, pace(T, null, 1), 10 * MIN - 1, null],
    ['one result at ten minutes', ON, pace(T, null, 1), 10 * MIN, STILL(10)],
    ['reminded since the change: counted from the reminder', ON, pace(T, T + 10 * MIN, 1), 20 * MIN - 1, null],
    ['reminded ten minutes ago', ON, pace(T, T + 10 * MIN, 1), 20 * MIN, STILL(20)],
    ['off', switchOff(ON, 'band', T + 1), pace(null, null, 50), 60 * MIN, null],
    ['never told a board', { ...ON, board: null }, pace(null, null, 50), 60 * MIN, null],
  ] as const)('reminds: %s', (_name, s, p, after, line) => {
    expect(boardReminder(s, p, T + after)).toBe(line);
  });
});
