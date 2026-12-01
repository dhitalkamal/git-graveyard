import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openWardRepo } from './ward-read.js';

const COMMAND = 'graveyard ward hook || true';

const KIRO_FILE = {
  version: 'v1',
  hooks: [{
    name: 'graveyard-ward',
    description: 'Save the work tree before a destructive git command. Never blocks.',
    trigger: 'PreToolUse',
    matcher: 'shell',
    action: { type: 'command', command: COMMAND },
    timeout: 30,
  }],
};

const CLAUDE_ENTRY = { matcher: 'Bash', hooks: [{ type: 'command', command: COMMAND }] };

// two-space indent, a final newline, non-ASCII escaped so the file is ASCII
const serialize = (value) => `${JSON.stringify(value, null, 2).replace(/[^\x20-\x7e\n]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`;

const hasHook = (entries) => entries.some((e) => (e?.hooks ?? []).some((h) => String(h?.command).includes('graveyard ward hook')));

// dir: any directory in the repo. Returns [{ path, result }]
export async function install({ dir, kiro = false, claude = false, env = process.env }) {
  const repo = await openWardRepo(dir, { env });
  const done = [];
  if (kiro) {
    const path = join(repo.top, '.kiro', 'hooks', 'graveyard-ward.json');
    const text = serialize(KIRO_FILE);
    const had = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (had === text) done.push({ path, result: 'already installed' });
    else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      done.push({ path, result: had === null ? 'installed' : 'updated' });
    }
  }
  if (claude) {
    const path = join(repo.top, '.claude', 'settings.json');
    const settings = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
    settings.hooks ??= {};
    settings.hooks.PreToolUse ??= [];
    if (hasHook(settings.hooks.PreToolUse)) done.push({ path, result: 'already installed' });
    else {
      settings.hooks.PreToolUse.push(CLAUDE_ENTRY);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, serialize(settings));
      done.push({ path, result: 'installed' });
    }
  }
  return done;
}
