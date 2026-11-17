import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBatch } from '../src/batch.js';
import { spawnCount } from '../src/git.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

function blobs(repo, texts) {
  return texts.map((t) => git(repo, 'hash-object', '-w', '--stdin', { input: t }).trim());
}

test('reads 3 objects through one process', async () => {
  const repo = makeRepo();
  try {
    const texts = ['one\n', 'two\nlines\n', 'x'.repeat(200000)];
    const shas = blobs(repo, texts);
    const before = spawnCount();
    const batch = openBatch(repo);
    const objs = await Promise.all(shas.map((s) => batch.get(s)));
    await batch.close();
    assert.equal(spawnCount() - before, 1);
    assert.deepEqual(objs.map((o) => o.type), ['blob', 'blob', 'blob']);
    assert.deepEqual(objs.map((o) => o.data.toString()), texts);
  } finally {
    removeDir(repo);
  }
});

test('a missing object resolves to null and the stream stays in step', async () => {
  const repo = makeRepo();
  try {
    const [sha] = blobs(repo, ['kept\n']);
    const batch = openBatch(repo);
    const missing = await batch.get('0'.repeat(40));
    const found = await batch.get(sha);
    await batch.close();
    assert.equal(missing, null);
    assert.equal(found.data.toString(), 'kept\n');
  } finally {
    removeDir(repo);
  }
});

test('check mode gives type and size without contents', async () => {
  const repo = makeRepo();
  try {
    const [sha] = blobs(repo, ['12345']);
    const batch = openBatch(repo, { check: true });
    const obj = await batch.get(sha);
    await batch.close();
    assert.deepEqual(obj, { sha, type: 'blob', size: 5 });
  } finally {
    removeDir(repo);
  }
});

test('a name that is not a sha is refused', async () => {
  const repo = makeRepo();
  try {
    const batch = openBatch(repo);
    await assert.rejects(batch.get('HEAD\nmain'), /not an object id/);
    await batch.close();
  } finally {
    removeDir(repo);
  }
});
