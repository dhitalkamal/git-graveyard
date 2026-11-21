import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { devNull } from 'node:os';
import assert from 'node:assert/strict';
import { openWriter } from '../src/gitw.js';
import { makeFakeGit } from './fixtures/fake-git.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';
import { openRepo } from '../src/repo.js';

function setup() {
  const fake = makeFakeGit();
  const tempDir = makeDir('graveyard-temp-');
  const repo = { dir: tempDir, top: tempDir, format: 'sha1' };
  const w = openWriter({ repo, tempDir, baseEnv: fake.baseEnv });
  const done = () => { removeDir(fake.dir); removeDir(tempDir); };
  return { fake, tempDir, w, done };
}

test('refuses git checkout before it starts git', async () => {
  const { fake, w, done } = setup();
  try {
    await assert.rejects(() => w.run(['checkout', 'main']), { name: 'GitRefused' });
    assert.deepEqual(fake.calls(), []);
  } finally { done(); }
});

test('refuses every command that is not on the allowlist', async () => {
  const { fake, w, done } = setup();
  try {
    for (const sub of ['switch', 'reset', 'restore', 'clean', 'hash-object', 'mktree', 'config', 'push', 'gc', 'add', 'commit']) {
      await assert.rejects(() => w.run([sub, 'x']), { name: 'GitRefused' }, sub);
    }
    assert.deepEqual(fake.calls(), []);
  } finally { done(); }
});

test('lets commit-tree reach git', async () => {
  const { fake, w, done } = setup();
  try {
    await w.run(['commit-tree', 'abc']);
    assert.equal(fake.calls().length, 1);
    assert.match(fake.calls()[0], /commit-tree abc$/);
  } finally { done(); }
});

test('[R9.3] refuses read-tree when GIT_INDEX_FILE is unset', async () => {
  const { fake, w, done } = setup();
  try {
    await assert.rejects(() => w.run(['read-tree', 'abc']), { name: 'IndexGuard' });
    assert.deepEqual(fake.calls(), []);
  } finally { done(); }
});

test('[R9.3] the index guard refuses every path outside the temp directory', async () => {
  const { fake, tempDir, w, done } = setup();
  const other = makeDir('graveyard-other-');
  const target = makeDir('graveyard-target-');
  try {
    symlinkSync(target, join(tempDir, 'linkdir'));
    symlinkSync(join(target, 'real'), join(tempDir, 'linkfile'));
    writeFileSync(join(target, 'real'), '');
    const cases = {
      'a path in the repo': join(tempDir, '..', 'repo-like', 'index'),
      'a path in tmpdir outside the temp directory': join(other, 'index'),
      'a .. path': join(tempDir, 'sub', '..', '..', 'x', 'index'),
      'a relative path': 'index',
      'a symlinked directory': join(tempDir, 'linkdir', 'index'),
      'a symlinked index file': join(tempDir, 'linkfile'),
    };
    for (const [name, indexFile] of Object.entries(cases)) {
      await assert.rejects(() => w.run(['read-tree', 'abc'], { indexFile }), { name: 'IndexGuard' }, name);
      await assert.rejects(() => w.run(['write-tree'], { indexFile }), { name: 'IndexGuard' }, name);
      await assert.rejects(() => w.run(['update-index', '-z', '--index-info'], { indexFile }), { name: 'IndexGuard' }, name);
    }
    assert.deepEqual(fake.calls(), []);
    await w.run(['read-tree', 'abc'], { indexFile: join(tempDir, 'index') });
    assert.equal(fake.calls().length, 1);
  } finally { done(); removeDir(other); removeDir(target); }
});

test('[R5.6] every call starts with hooks and signing turned off', async () => {
  const { fake, tempDir, w, done } = setup();
  try {
    await w.run(['commit-tree', 'abc']);
    await w.run(['write-tree'], { indexFile: join(tempDir, 'index') });
    const head = `-c core.hooksPath=${devNull} -c commit.gpgsign=false -c tag.gpgsign=false -c `;
    assert.equal(fake.calls().length, 2);
    for (const call of fake.calls()) assert.ok(call.startsWith(head), call);
  } finally { done(); }
});

const Z40 = '0'.repeat(40);
const SHA = 'a'.repeat(40);
const goodRef = ['update-ref', '-m', 'graveyard: revive c:1a2b3c4', 'refs/heads/graveyard/lost-commits-1a2b3c4', SHA, Z40];

test('[R4.3] refuses update-ref with a non-zero old value', async () => {
  const { fake, w, done } = setup();
  try {
    const bad = [...goodRef.slice(0, 5), 'b'.repeat(40)];
    await assert.rejects(() => w.run(bad), { name: 'GitRefused' });
    await assert.rejects(() => w.run([...goodRef.slice(0, 5), '0'.repeat(64)]), { name: 'GitRefused' });
    assert.deepEqual(fake.calls(), []);
  } finally { done(); }
});

test('refuses update-ref outside refs/heads/graveyard/, without -m or with another message', async () => {
  const { fake, w, done } = setup();
  try {
    const refused = [
      ['update-ref', '-m', goodRef[2], 'refs/heads/main', SHA, Z40],
      ['update-ref', '-m', goodRef[2], 'refs/graveyard/ward/1', SHA, Z40],
      ['update-ref', goodRef[3], SHA, Z40],
      ['update-ref', '-m', 'move it', goodRef[3], SHA, Z40],
      ['update-ref', '-d', goodRef[3]],
      [...goodRef, 'extra'],
    ];
    for (const args of refused) await assert.rejects(() => w.run(args), { name: 'GitRefused' }, args.join(' '));
    assert.deepEqual(fake.calls(), []);
    await w.run(goodRef);
    assert.equal(fake.calls().length, 1);
  } finally { done(); }
});

test('a sha-256 repo needs a 64 character zero old id', async () => {
  const fake = makeFakeGit();
  const w = openWriter({ repo: { dir: '/', top: '/', format: 'sha256' }, tempDir: fake.dir, baseEnv: fake.baseEnv });
  try {
    await assert.rejects(() => w.run(goodRef), { name: 'GitRefused' });
    await w.run([...goodRef.slice(0, 4), 'c'.repeat(64), '0'.repeat(64)]);
    assert.equal(fake.calls().length, 1);
  } finally { removeDir(fake.dir); }
});

test('the new branch reflog first line is graveyard: revive <id>', async () => {
  const dir = makeRepo();
  const tempDir = makeDir('graveyard-temp-');
  try {
    const head = git(dir, 'rev-parse', 'HEAD').trim();
    const w = openWriter({ repo: await openRepo(dir), tempDir });
    await w.run(['update-ref', '-m', 'graveyard: revive c:1a2b3c4', 'refs/heads/graveyard/x-1', head, Z40]);
    const log = git(dir, 'reflog', 'show', '--format=%gs', 'refs/heads/graveyard/x-1').trim();
    assert.equal(log, 'graveyard: revive c:1a2b3c4');
    await assert.rejects(() => w.run(['update-ref', '-m', 'graveyard: revive c:1a2b3c4', 'refs/heads/graveyard/x-1', head, Z40]));
  } finally { removeDir(dir); removeDir(tempDir); }
});

function bareEnv(home) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('GIT_')) env[k] = v;
  return { ...env, HOME: home, XDG_CONFIG_HOME: home, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_SYSTEM: devNull };
}

test('commit-tree uses Graveyard <graveyard@localhost> when git var fails', async () => {
  const dir = makeDir('graveyard-noid-');
  const home = makeDir('graveyard-home-');
  const tempDir = makeDir('graveyard-temp-');
  try {
    const baseEnv = bareEnv(home);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir, env: baseEnv });
    execFileSync('git', ['config', 'user.useConfigOnly', 'true'], { cwd: dir, env: baseEnv });
    assert.throws(() => execFileSync('git', ['var', 'GIT_AUTHOR_IDENT'], { cwd: dir, env: baseEnv, stdio: 'pipe' }));
    const tree = execFileSync('git', ['hash-object', '-t', 'tree', '-w', '--stdin'], { cwd: dir, env: baseEnv, input: '' }).toString().trim();
    const w = openWriter({ repo: await openRepo(dir, { baseEnv }), tempDir, baseEnv });
    const sha = (await w.run(['commit-tree', tree], { input: 'x\n' })).trim();
    const body = execFileSync('git', ['cat-file', '-p', sha], { cwd: dir, env: baseEnv }).toString();
    assert.match(body, /^author Graveyard <graveyard@localhost> /m);
    assert.match(body, /^committer Graveyard <graveyard@localhost> /m);
    assert.equal(execFileSync('git', ['config', '--local', '--list'], { cwd: dir, env: baseEnv }).toString().includes('graveyard'), false);
  } finally { removeDir(dir); removeDir(home); removeDir(tempDir); }
});

test('a GIT_INDEX_FILE in the caller environment never reaches commit-tree or update-ref', async () => {
  const fake = makeFakeGit();
  const w = openWriter({ repo: { dir: '/', top: '/', format: 'sha1' }, tempDir: fake.dir, baseEnv: { ...fake.baseEnv, GIT_INDEX_FILE: '/real/repo/.git/index' } });
  try {
    await w.run(['commit-tree', 'abc']);
    await w.run(goodRef);
    assert.equal(fake.raw().includes('/real/repo'), false);
    assert.ok(fake.raw().includes('index=unset'));
  } finally { removeDir(fake.dir); }
});

test('refuses update-index, read-tree and write-tree with flags the design does not list', async () => {
  const { fake, tempDir, w, done } = setup();
  const indexFile = join(tempDir, 'index');
  try {
    const refused = [
      ['update-index', '--add', '--cacheinfo', `100644,${SHA},x`],
      ['update-index', '-z', '--index-info', '--add'],
      ['update-index', '--index-info', '-z'],
      ['update-index', '-z'],
      ['update-index'],
      ['read-tree', '--reset', 'abc'],
      ['read-tree', '-u', 'abc'],
      ['read-tree', '-m', 'abc'],
      ['read-tree'],
      ['read-tree', 'abc', 'def'],
      ['write-tree', '--prefix=x'],
      ['write-tree', '--missing-ok'],
      ['write-tree', 'extra'],
    ];
    for (const args of refused) await assert.rejects(() => w.run(args, { indexFile }), { name: 'GitRefused' }, args.join(' '));
    assert.deepEqual(fake.calls(), []);
    await w.run(['update-index', '-z', '--index-info'], { indexFile });
    await w.run(['read-tree', 'abc'], { indexFile });
    await w.run(['write-tree'], { indexFile });
    assert.equal(fake.calls().length, 3);
  } finally { done(); }
});
