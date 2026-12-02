import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openWardWriter } from '../src/ward-write.js';
import { makeArgvProgram } from './fixtures/ward-fakes.js';
import { makeDir, removeDir } from './fixtures/repo.js';
import { makeWardEnv } from './fixtures/ward-env.js';

// a temp HOME and no global git config, so these tests never read the real ones
const base = makeWardEnv();
after(() => base.cleanup());

const SHA = 'a'.repeat(40);
const ZERO = '0'.repeat(40);

function setup(extra = {}) {
  const fake = makeArgvProgram('realgit');
  const tempDir = makeDir('graveyard-wtemp-');
  const repo = { dir: tempDir, top: tempDir, format: 'sha1' };
  const env = { ...base.env, ...fake.env, GRAVEYARD_REAL_GIT: fake.path, ...extra };
  const w = openWardWriter({ repo, tempDir, env });
  return { fake, tempDir, w, indexFile: join(tempDir, 'index'), done: () => { removeDir(fake.dir); removeDir(tempDir); } };
}

const writeCalls = (fake) => fake.calls().filter((a) => a[0] !== 'var' && !a.includes('var'));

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
    assert.equal(writeCalls(fake).length, 5);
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
    for (const argv of writeCalls(fake)) {
      assert.deepEqual(argv.slice(0, 8), ['-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0', '-c', 'commit.gpgsign=false', '-c', 'core.fsmonitor=false']);
    }
    assert.equal(writeCalls(fake).length, 3);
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

test('without an identity commit-tree gets Graveyard <graveyard@localhost>, and config is not written; GRAVEYARD_NOW sets both dates', async () => {
  const { noIdentityRepo, plainGit } = await import('./fixtures/repo-states.js');
  const { readFileSync } = await import('node:fs');
  const { makeRepo } = await import('./fixtures/repo.js');
  const EMPTY = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
  const bare = noIdentityRepo();
  const temp = makeDir('graveyard-wtemp-');
  try {
    const repo = { top: bare.dir, dir: bare.dir, format: 'sha1' };
    const config = () => readFileSync(join(bare.dir, '.git', 'config'), 'utf8');
    const before = config();
    const w = openWardWriter({ repo, tempDir: temp, env: { ...bare.baseEnv, GRAVEYARD_NOW: '1790000000' } });
    const sha = (await w.run(['commit-tree', EMPTY])).trim();
    const shown = plainGit(bare.dir, bare.baseEnv, 'cat-file', '-p', sha);
    assert.match(shown, /^author Graveyard <graveyard@localhost> 1790000000 \+0000$/m);
    assert.match(shown, /^committer Graveyard <graveyard@localhost> 1790000000 \+0000$/m);
    assert.equal(config(), before);
    const w2 = openWardWriter({ repo, tempDir: temp, env: { ...bare.baseEnv, GRAVEYARD_NOW: 'abc' } });
    const sha2 = (await w2.run(['commit-tree', EMPTY])).trim();
    assert.doesNotMatch(plainGit(bare.dir, bare.baseEnv, 'cat-file', '-p', sha2), /1790000000/);
    const ok = makeRepo();
    try {
      const w3 = openWardWriter({ repo: { top: ok, dir: ok, format: 'sha1' }, tempDir: temp, env: { ...base.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'Real', GIT_AUTHOR_EMAIL: 'r@example.com', GIT_COMMITTER_NAME: 'Real', GIT_COMMITTER_EMAIL: 'r@example.com' } });
      const sha3 = (await w3.run(['commit-tree', EMPTY])).trim();
      assert.match(plainGit(ok, base.env, 'cat-file', '-p', sha3), /^author Real <r@example.com>/m);
    } finally { removeDir(ok); }
  } finally { removeDir(bare.dir); removeDir(bare.home); removeDir(temp); }
});

test('an aborted signal kills the slow git and rejects, in the write runner and in the read runner', async () => {
  const { makeSlowProgram } = await import('./fixtures/ward-fakes.js');
  const { runRead } = await import('../src/ward-read.js');
  const slow = makeSlowProgram('realgit');
  const tempDir = makeDir('graveyard-wtemp-');
  try {
    const env = { ...base.env, ...slow.env, GRAVEYARD_REAL_GIT: slow.path };
    for (const start of [
      (signal) => openWardWriter({ repo: { top: tempDir, format: 'sha1' }, tempDir, env, signal }).run(['commit-tree', SHA]),
      (signal) => runRead(['rev-parse', 'HEAD'], { cwd: tempDir, env, signal }),
    ]) {
      const ac = new AbortController();
      const t0 = Date.now();
      setTimeout(() => ac.abort(), 50);
      await assert.rejects(() => start(ac.signal), { name: 'AbortError' });
      assert.ok(Date.now() - t0 < 5000);
    }
  } finally { removeDir(slow.dir); removeDir(tempDir); }
});
