import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = new URL('../scripts/check-structure.mjs', import.meta.url).pathname;
const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

function repo(root: string, law: string, extra: Record<string, string> = {}): { code: number | null; out: string } {
  roots.push(root);
  const files: Record<string, string> = { 'SKILL.md': '---\nname: god-speed\n---\nLaw.\n', 'plugins/god-speed/law/SKILL.md': law, 'plugins/god-speed/src/a.ts': 'x\n', ...extra };
  for (const [name, text] of Object.entries(files)) { mkdirSync(join(root, name, '..'), { recursive: true }); writeFileSync(join(root, name), text); }
  const run = spawnSync('node', [SCRIPT, '--root', root], { encoding: 'utf8' });
  return { code: run.status, out: (run.stdout + run.stderr).trim() };
}

describe('check-structure', () => {
  it('passes equal law files', () => {
    expect(repo(mkdtempSync(join(tmpdir(), 'gs-structure-')), '---\nname: god-speed\n---\nLaw.\n')).toEqual({ code: 0, out: 'PASS structure: scanned 3 candidate contents' });
  });

  it('fails a law copy that differs, naming the copy command', () => {
    expect(repo(mkdtempSync(join(tmpdir(), 'gs-structure-')), '---\nname: god-speed\n---\nLaw!\n')).toEqual({ code: 1, out: 'FAIL structure: scanned 3 candidate contents\nLAW SKILL.md differs from plugins/god-speed/law/SKILL.md — fix: cp plugins/god-speed/law/SKILL.md SKILL.md' });
  });

  it('fails a skills directory in the plugin and Professor wording in its code', () => {
    const law = '---\nname: god-speed\n---\nLaw.\n';
    expect(repo(mkdtempSync(join(tmpdir(), 'gs-structure-')), law, { 'plugins/god-speed/skills/x/SKILL.md': 'x\n', 'plugins/god-speed/hooks/h.ts': 'run pfm\n' }).out.split('\n').sort())
      .toEqual(['FAIL structure: scanned 5 candidate contents', 'LAW plugins/god-speed/skills exists: the plugin must list no skill; its law is plugins/god-speed/law/SKILL.md', 'STANDALONE plugins/god-speed/hooks/h.ts']);
  });
});
