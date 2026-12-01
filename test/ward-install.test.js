import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { install } from '../src/ward-install.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { makeRepo, removeDir } from './fixtures/repo.js';

async function inRepo(fn) {
  const w = makeWardEnv();
  const dir = makeRepo();
  try {
    const kiroPath = join(dir, '.kiro', 'hooks', 'graveyard-ward.json');
    const claudePath = join(dir, '.claude', 'settings.json');
    await fn({ dir, env: w.env, kiroPath, claudePath, add: (opts) => install({ dir, env: w.env, ...opts }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

test('install --kiro writes .kiro/hooks/graveyard-ward.json with name graveyard-ward, trigger PreToolUse, matcher shell, timeout 30, two-space indent, a final newline, ASCII only', () => inRepo(async ({ kiroPath, add }) => {
  const r = await add({ kiro: true });
  assert.deepEqual(r.map((x) => x.path), [kiroPath]);
  const text = readFileSync(kiroPath, 'utf8');
  const file = JSON.parse(text);
  assert.equal(file.version, 'v1');
  assert.equal(file.hooks.length, 1);
  const [hook] = file.hooks;
  assert.equal(hook.name, 'graveyard-ward');
  assert.equal(hook.trigger, 'PreToolUse');
  assert.equal(hook.matcher, 'shell');
  assert.equal(hook.timeout, 30);
  assert.deepEqual(hook.action, { type: 'command', command: 'graveyard ward hook || true' });
  assert.equal(text, `${JSON.stringify(file, null, 2)}\n`);
  assert.equal(/[^\x20-\x7e\n]/.test(text), false);
}));
