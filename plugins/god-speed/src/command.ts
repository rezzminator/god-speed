import type { CommandInfo } from 'claude-code';

// `/god-speed`: the one spec its registration and its menu line both use, and who holds the name when the
// registration is refused. A skill or command of the same name (the standalone god-speed skill, another plugin)
// keeps the name; this plugin's `command.run` hook still answers it, and `command.describe` gives it this line.

export const COMMAND_SPEC = { name: 'god-speed', description: 'Turn god speed on or off for this chat, or show it', argumentHint: '[on|off|status|decisions]', immediate: true } as const;

/** The command `list` names that holds `/god-speed` for another owner than `plugin`, matched in any case; undefined when none. */
export function commandHolder(list: readonly CommandInfo[], plugin: string): CommandInfo | undefined {
  return list.find((c) => c.name.toLowerCase() === COMMAND_SPEC.name && !(c.source === 'plugin' && c.plugin === plugin));
}
