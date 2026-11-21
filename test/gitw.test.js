import { test } from 'node:test';
import { symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { devNull } from 'node:os';
import assert from 'node:assert/strict';
import { openWriter } from '../src/gitw.js';
import { makeFakeGit } from './fixtures/fake-git.js';
import { makeDir, removeDir } from './fixtures/repo.js';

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
