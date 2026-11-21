import { test } from 'node:test';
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
