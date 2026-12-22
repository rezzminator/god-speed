import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOOLS } from '../plugins/god-speed/src/tools';

// TOOLS is what the hooks register, one $.tool.register each; the function-hook test holds the registered names equal to it.
const LAW = new URL('../plugins/god-speed/law/SKILL.md', import.meta.url).pathname;

describe('tools', () => {
  it('the law names every tool the plugin registers, and no other god_speed_ tool', () => {
    const registered = TOOLS.map((tool) => tool.name).sort();
    const named = [...new Set(readFileSync(LAW, 'utf8').match(/\bgod_speed_[a-z_]+/g) ?? [])].sort();
    expect({ path: LAW, registered: registered.length > 0, named }).toEqual({ path: LAW, registered: true, named: registered });
  });
});
