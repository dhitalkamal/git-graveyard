import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { guard, timeoutOf } from '../src/ward-guard.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { makeSlowProgram } from './fixtures/ward-fakes.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

// a private temp folder, so counting ward temp directories ignores other test files running at once
process.env.TMPDIR = makeDir('graveyard-private-tmp-');
after(() => removeDir(process.env.TMPDIR));

async function inRepo(fn, extra = {}) {
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000', ...extra });
  const dir = makeRepo();
  try {
    const lines = [];
    const run = (line, opts = {}) => guard(line, dir, { env: w.env, warn: (l) => lines.push(l), ...opts });
    await fn({ dir, env: w.env, lines, run, g: (...a) => git(dir, ...a, { env: w.env }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

test("a destructive call makes a ward and prints 'graveyard: saved w:<id> before <text>. Raise it with: graveyard revive w:<id>' once; nothing to save and already saved print nothing", () => inRepo(async ({ dir, lines, run }) => {
  await run('git reset --hard');
  assert.deepEqual(lines, [], 'clean tree: nothing to save');
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  const r = await run('git reset --hard HEAD~1 && git clean -fd');
  assert.equal(r.saved.length, 1);
  const id = r.saved[0].id;
  assert.deepEqual(lines, [`graveyard: saved w:${id} before git reset --hard HEAD~1. Raise it with: graveyard revive w:${id}`]);
  await run('git reset --hard');
  assert.equal(lines.length, 1, 'already saved: no second line');
  await run('git status');
  assert.equal(lines.length, 1);
}));

test("a failing snapshot prints 'graveyard: ward failed: <what happened>. The command runs anyway.' and the guard returns", () => inRepo(async ({ dir, env, lines, run }) => {
  const boom = async () => { throw new Error(`cannot lock ref.${'x'.repeat(300)}\nsecond line`); };
  const r = await run('git reset --hard', { snapshot: boom });
  assert.deepEqual(r, { saved: [] });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^graveyard: ward failed: cannot lock ref\.x+\. The command runs anyway\.$/);
  assert.ok(lines[0].length < 260);
  lines.length = 0;
  await run('git reset --hard', { env: { ...env, GRAVEYARD_REAL_GIT: '/nonexistent/git' } });
  assert.deepEqual(lines, ['graveyard: ward failed: git not found on PATH. Install git and try again. The command runs anyway.']);
}));

const wardDirs = () => readdirSync(tmpdir()).filter((n) => n.startsWith('graveyard-ward-'));

test('with GRAVEYARD_WARD_TIMEOUT_MS=50 and the slow git the guard returns within a second and warns that it took longer than the limit', () => inRepo(async ({ dir, env, lines, run }) => {
  const slow = makeSlowProgram();
  try {
    writeFileSync(join(dir, 'a.txt'), 'edited\n');
    const t0 = Date.now();
    const r = await run('git reset --hard', { env: { ...env, GRAVEYARD_REAL_GIT: slow.path, GRAVEYARD_WARD_TIMEOUT_MS: '50' } });
    assert.ok(Date.now() - t0 < 1000);
    assert.deepEqual(r, { saved: [] });
    assert.deepEqual(lines, ['graveyard: ward failed: it took longer than 0.05 seconds. The command runs anyway.']);
  } finally { removeDir(slow.dir); }
}));

test('a value that is not a positive integer is ignored', () => {
  assert.equal(timeoutOf({ GRAVEYARD_WARD_TIMEOUT_MS: '50' }), 50);
  for (const v of ['0', '-5', '1.5', 'abc', '', ' 7', '1e3', undefined]) assert.equal(timeoutOf({ GRAVEYARD_WARD_TIMEOUT_MS: v }), 20000, String(v));
  assert.equal(timeoutOf({}), 20000);
});

test('a timeout in the middle of the snapshot leaves no temp directory', () => inRepo(async ({ dir, env, run }) => {
  const stall = makeDir('graveyard-stall-');
  try {
    const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    const fake = join(stall, 'git');
    writeFileSync(fake, `#!/bin/sh\nfor a in "$@"; do [ "$a" = read-tree ] && exec sleep 30; done\nexec ${real} "$@"\n`);
    chmodSync(fake, 0o755);
    const before = wardDirs().length;
    await run('git reset --hard', { env: { ...env, GRAVEYARD_REAL_GIT: fake, GRAVEYARD_WARD_TIMEOUT_MS: '400' } });
    assert.equal(wardDirs().length, before);
  } finally { removeDir(stall); }
}));

test('the timer does not keep the process alive', async () => {
  const w = makeWardEnv();
  const dir = makeRepo();
  try {
    const src = fileURLToPath(new URL('../src/ward-guard.js', import.meta.url));
    const code = `import(${JSON.stringify(src)}).then((m) => m.guard('git status', ${JSON.stringify(dir)}, { warn() {} }))`;
    const t0 = Date.now();
    execFileSync(process.execPath, ['-e', code], { env: { ...w.env, GRAVEYARD_WARD_TIMEOUT_MS: '600000' }, timeout: 10000 });
    assert.ok(Date.now() - t0 < 8000);
  } finally { removeDir(dir); w.cleanup(); }
});

test('an error thrown inside judge is caught, warned about and returned', () => inRepo(async ({ lines, run }) => {
  const r = await run(null);
  assert.deepEqual(r, { saved: [] });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^graveyard: ward failed: .+\. The command runs anyway\.$/);
}));
