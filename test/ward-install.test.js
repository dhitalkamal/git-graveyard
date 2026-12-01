import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

const ENTRY = { matcher: 'Bash', hooks: [{ type: 'command', command: 'graveyard ward hook || true' }] };

test('install --claude merges one PreToolUse entry with matcher Bash and keeps every other key and every other entry; it creates .claude/settings.json and its folder when missing', () => inRepo(async ({ dir, claudePath, add }) => {
  assert.equal(existsSync(join(dir, '.claude')), false);
  await add({ claude: true });
  assert.deepEqual(JSON.parse(readFileSync(claudePath, 'utf8')), { hooks: { PreToolUse: [ENTRY] } });
  rmSync(claudePath);
  const other = { matcher: 'Write', hooks: [{ type: 'command', command: 'echo caf\u00e9' }] };
  const start = { model: 'x', permissions: { allow: ['Bash(ls)'] }, hooks: { PostToolUse: [other], PreToolUse: [other] }, note: 'caf\u00e9' };
  writeFileSync(claudePath, JSON.stringify(start));
  await add({ claude: true });
  const text = readFileSync(claudePath, 'utf8');
  assert.deepEqual(JSON.parse(text), { ...start, hooks: { PostToolUse: [other], PreToolUse: [other, ENTRY] } });
  assert.deepEqual(Object.keys(JSON.parse(text)), ['model', 'permissions', 'hooks', 'note']);
  assert.equal(/[^\x20-\x7e\n]/.test(text), false);
  assert.ok(text.endsWith('}\n'));
}));
