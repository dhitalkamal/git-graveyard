import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openWardWriter } from '../src/ward-write.js';
import { makeArgvProgram } from './fixtures/ward-fakes.js';
import { makeDir, removeDir } from './fixtures/repo.js';

const SHA = 'a'.repeat(40);
const ZERO = '0'.repeat(40);

function setup(extra = {}) {
  const fake = makeArgvProgram('realgit');
  const tempDir = makeDir('graveyard-wtemp-');
  const repo = { dir: tempDir, top: tempDir, format: 'sha1' };
  const env = { ...process.env, ...fake.env, GRAVEYARD_REAL_GIT: fake.path, ...extra };
  const w = openWardWriter({ repo, tempDir, env });
  return { fake, tempDir, w, indexFile: join(tempDir, 'index'), done: () => { removeDir(fake.dir); removeDir(tempDir); } };
}

test('[R13.3] refuses git checkout before it starts git, and every other form outside the allowlist', async () => {
  const { fake, w, indexFile, done } = setup();
  try {
    const bad = [['checkout', 'main'], ['reset', '--hard'], ['read-tree', '--reset', SHA], ['read-tree'], ['add', '-A'], ['add', '.'],
      ['add', '-A', '--ignore-errors', 'file'], ['write-tree', '--missing-ok'], ['commit-tree', SHA, '-m', 'x'], ['commit-tree', 'HEAD'],
      ['update-ref', 'refs/heads/main', SHA, ZERO], ['stash', 'drop'], ['clean', '-fd'], ['config', 'a', 'b']];
    for (const args of bad) await assert.rejects(() => w.run(args, { indexFile }), { name: 'GitRefused' }, args.join(' '));
    assert.deepEqual(fake.calls(), []);
    await w.run(['read-tree', SHA], { indexFile });
    await w.run(['add', '-A', '--ignore-errors'], { indexFile });
    await w.run(['write-tree'], { indexFile });
    await w.run(['commit-tree', SHA], {});
    await w.run(['commit-tree', SHA, '-p', SHA], {});
    assert.equal(fake.calls().length, 5);
  } finally { done(); }
});

test('update-ref refuses a non-zero old value, a wrong id length and a ref name with a slash or a dot; -d needs the old id', async () => {
  const { w, fake, done } = setup();
  try {
    const ref = 'refs/graveyard/ward/20260101T000000';
    for (const args of [['update-ref', ref, SHA, SHA], ['update-ref', ref, 'abc', ZERO], ['update-ref', ref, SHA, '0'.repeat(64)],
      ['update-ref', 'refs/graveyard/ward/a/b', SHA, ZERO], ['update-ref', 'refs/graveyard/ward/a.b', SHA, ZERO], ['update-ref', 'refs/graveyard/ward/', SHA, ZERO],
      ['update-ref', 'refs/graveyard/ward/../heads/main', SHA, ZERO], ['update-ref', '-d', ref], ['update-ref', '-d', ref, 'abc'],
      ['update-ref', '-d', 'refs/heads/main', SHA], ['update-ref', '-m', 'x', ref, SHA, ZERO]]) {
      await assert.rejects(() => w.run(args), { name: 'GitRefused' }, args.join(' '));
    }
    assert.deepEqual(fake.calls(), []);
    await w.run(['update-ref', ref, SHA, ZERO]);
    await w.run(['update-ref', `${ref}-2`, SHA, ZERO]);
    await w.run(['update-ref', '-d', ref, SHA]);
    assert.equal(fake.calls().length, 3);
  } finally { done(); }
});

test('[R5.5] every call starts with -c core.hooksPath=<null device>, -c gc.auto=0, -c commit.gpgsign=false and -c core.fsmonitor=false', async () => {
  const { w, fake, indexFile, done } = setup();
  try {
    await w.run(['write-tree'], { indexFile });
    await w.run(['commit-tree', SHA]);
    await w.run(['update-ref', 'refs/graveyard/ward/x', SHA, ZERO]);
    for (const argv of fake.calls()) {
      assert.deepEqual(argv.slice(0, 8), ['-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0', '-c', 'commit.gpgsign=false', '-c', 'core.fsmonitor=false']);
    }
    assert.equal(fake.calls().length, 3);
  } finally { done(); }
});

test('refuses read-tree, add and write-tree when GIT_INDEX_FILE is unset or outside the temp directory; the others run without an index', async () => {
  const { w, fake, tempDir, indexFile, done } = setup({ GIT_INDEX_FILE: '/real/index' });
  const other = makeDir('graveyard-wother-');
  try {
    for (const args of [['read-tree', SHA], ['add', '-A', '--ignore-errors'], ['write-tree']]) {
      await assert.rejects(() => w.run(args), { name: 'IndexGuard' }, `${args[0]} unset`);
      await assert.rejects(() => w.run(args, { indexFile: join(other, 'index') }), { name: 'IndexGuard' }, `${args[0]} outside`);
      await assert.rejects(() => w.run(args, { indexFile: join(tempDir, '..', 'x', 'index') }), { name: 'IndexGuard' }, `${args[0]} dotdot`);
      await assert.rejects(() => w.run(args, { indexFile: 'index' }), { name: 'IndexGuard' }, `${args[0]} relative`);
    }
    assert.deepEqual(fake.calls(), []);
    await w.run(['write-tree'], { indexFile });
    await w.run(['commit-tree', SHA]);
    await w.run(['update-ref', 'refs/graveyard/ward/x', SHA, ZERO]);
    const [a, b, c] = fake.envs();
    assert.equal(a.GIT_INDEX_FILE, indexFile);
    assert.equal('GIT_INDEX_FILE' in b, false);
    assert.equal('GIT_INDEX_FILE' in c, false);
  } finally { done(); removeDir(other); }
});

test('add exit 1 returns code and stderr and does not throw; add exit 128 throws; other commands throw on exit 1', async () => {
  const one = setup({ FAKE_EXIT: '1' });
  const many = setup({ FAKE_EXIT: '128' });
  try {
    const r = await one.w.runAdd({ indexFile: one.indexFile });
    assert.equal(r.code, 1);
    assert.equal(typeof r.stderr, 'string');
    await assert.rejects(() => one.w.run(['write-tree'], { indexFile: one.indexFile }), { name: 'GitFailed' });
    await assert.rejects(() => many.w.runAdd({ indexFile: many.indexFile }), { name: 'GitFailed' });
  } finally { one.done(); many.done(); }
});
