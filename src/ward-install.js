import { mkdirSync, writeFileSync } from 'node:fs';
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

const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;

// dir: any directory in the repo. Returns [{ path, result }]
export async function install({ dir, kiro = false, env = process.env }) {
  const repo = await openWardRepo(dir, { env });
  const done = [];
  if (kiro) {
    const path = join(repo.top, '.kiro', 'hooks', 'graveyard-ward.json');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, serialize(KIRO_FILE));
    done.push({ path, result: 'installed' });
  }
  return done;
}
