import { describe, expect, it } from 'vitest';
import { BOARD_MAX_BYTES, boardCallNamed, boardFilePath, boardOversized, boardPaneAllowed, boardReminder, boardText, boardUnreadable, boardWriteRefused, type BoardPace } from '../plugins/god-speed/src/board';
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
    expect(boardPaneAllowed({ ...s, paneClosedAt }, isChange, true)).toBe(true);
  });

  const FIRST = `god-speed: write the board ${PATH} now: the goal, where the work stands, what comes next.`;
  const NONE = `god-speed: this run still has no board: write ${PATH}`;
  const WRITTEN = (results: string) => `god-speed: ${results} since the board was last written. Where a part is finished or something is decided that it does not show yet, rewrite it whole before the next part: ${PATH}`;
  const pace = (changedAt: number | null, remindedAt: number | null, steps: number, unanswered = 0, sinceChange = steps): BoardPace => ({ changedAt, remindedAt, steps, unanswered, sinceChange });
  it.each([
    ['a run\'s third result, no board', ON, pace(null, null, 3), 1000, FIRST],
    ['a run\'s second result, no board', ON, pace(null, null, 2), 1000, null],
    ['a run\'s second result an hour in, no board', ON, pace(null, null, 2), 60 * MIN, null],
    ['a board of an earlier run', ON, pace(T - 1, T - 1, 3), 1000, FIRST],
    ['a count of unanswered reminders of an earlier run', ON, pace(null, T - 1, 3, 9), 1000, FIRST],
    ['written as the run began', ON, pace(T, null, 2), 1000, null],
    ['reminded once, still none: two results', ON, pace(null, T + 1000, 2, 1), MIN, null],
    ['reminded once, still none: three results', ON, pace(null, T + 1000, 3, 1), 2000, NONE],
    ['reminded once, still none: a tick short of a minute', ON, pace(null, T + 1000, 1, 1), MIN + 999, null],
    ['reminded once, still none: at a minute', ON, pace(null, T + 1000, 1, 1), MIN + 1000, NONE],
    ['reminded twice, still none: five results', ON, pace(null, T + 1000, 5, 2), MIN + 1000, null],
    ['reminded twice, still none: six results', ON, pace(null, T + 1000, 6, 2), 2000, NONE],
    ['written, two results a tick short of a minute', ON, pace(T, null, 2), MIN - 1, null],
    ['written, three results at once', ON, pace(T, null, 3), 1, WRITTEN('3 results')],
    ['written, one result at a minute', ON, pace(T, null, 1), MIN, WRITTEN('1 result')],
    ['counted since the change, not the reminder', ON, pace(T, T + 1000, 6, 1, 9), 2000, WRITTEN('9 results')],
    ['one unanswered: five results', ON, pace(T, T + 1000, 5, 1), 2000, null],
    ['one unanswered: six results', ON, pace(T, T + 1000, 6, 1), 2000, WRITTEN('6 results')],
    ['one unanswered: a tick short of two minutes', ON, pace(T, T + 1000, 1, 1), 2 * MIN + 999, null],
    ['one unanswered: at two minutes', ON, pace(T, T + 1000, 1, 1), 2 * MIN + 1000, WRITTEN('1 result')],
    ['two unanswered: eleven results', ON, pace(T, T + 1000, 11, 2), 2000, null],
    ['two unanswered: twelve results', ON, pace(T, T + 1000, 12, 2), 2000, WRITTEN('12 results')],
    ['two unanswered: a tick short of four minutes', ON, pace(T, T + 1000, 1, 2), 4 * MIN + 999, null],
    ['two unanswered: at four minutes', ON, pace(T, T + 1000, 1, 2), 4 * MIN + 1000, WRITTEN('1 result')],
    ['three unanswered: 23 results', ON, pace(T, T + 1000, 23, 3), 2000, null],
    ['three unanswered: 24 results', ON, pace(T, T + 1000, 24, 3), 2000, WRITTEN('24 results')],
    ['three unanswered: a tick short of eight minutes', ON, pace(T, T + 1000, 1, 3), 8 * MIN + 999, null],
    ['three unanswered: at eight minutes', ON, pace(T, T + 1000, 1, 3), 8 * MIN + 1000, WRITTEN('1 result')],
    ['capped: 23 results', ON, pace(T, T + 1000, 23, 9), 2000, null],
    ['capped: 24 results', ON, pace(T, T + 1000, 24, 9), 2000, WRITTEN('24 results')],
    ['capped: a tick short of ten minutes', ON, pace(T, T + 1000, 1, 4), 10 * MIN + 999, null],
    ['capped: at ten minutes', ON, pace(T, T + 1000, 1, 4), 10 * MIN + 1000, WRITTEN('1 result')],
    ['off', switchOff(ON, 'band', T + 1), pace(null, null, 50), 60 * MIN, null],
    ['never told a board', { ...ON, board: null }, pace(null, null, 50), 60 * MIN, null],
  ] as const)('reminds: %s', (_name, s, p, after, line) => {
    expect(boardReminder(s, p, T + after)).toBe(line);
  });

  const REFUSED = `god-speed: that write did not land, so the user still sees the old board. Read ${PATH}, then write it whole again before anything else.`;
  const OFF_NOW = switchOff(ON, 'model', T + 5);
  it.each([
    ['a Write', 'Write', PATH, undefined, ON, null, REFUSED],
    ['an Edit', 'Edit', PATH, undefined, ON, T, REFUSED],
    ['a Read', 'Read', PATH, undefined, ON, T, null],
    ['a Bash call', 'Bash', PATH, undefined, ON, T, null],
    ['a sub-agent', 'Write', PATH, 'a1', ON, T, null],
    ['another path', 'Write', `${PATH}.bak`, undefined, ON, T, null],
    ['the same file spelled otherwise', 'Write', '/h/gs/../gs/board.s1.md', undefined, ON, T, null],
    ['no path', 'Write', undefined, undefined, ON, T, null],
    ['a path that is no string', 'Write', [PATH], undefined, ON, T, null],
    ['off, in the turn that switched it off', 'Write', PATH, undefined, OFF_NOW, T + 4, REFUSED],
    ['off, as that turn began', 'Write', PATH, undefined, OFF_NOW, T + 5, REFUSED],
    ['off before this turn', 'Write', PATH, undefined, OFF_NOW, T + 6, null],
    ['off, no turn seen', 'Write', PATH, undefined, OFF_NOW, null, null],
    ['never on', 'Write', PATH, undefined, OFF, T, null],
  ] as const)('a refused write: %s', (_name, tool, filePath, agentId, s, turnAt, line) => {
    expect(boardWriteRefused({ tool, filePath, ...(agentId === undefined ? {} : { agentId }) }, PATH, s, turnAt)).toBe(line);
  });
});
