import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { findInIndex } from '../src/pack-index.js';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeIdx } from './fixtures/pack-files.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

const hex = (bytes) => fc.uint8Array({ minLength: bytes, maxLength: bytes }).map((a) => Buffer.from(a).toString('hex'));
const shaSet = fc.uniqueArray(hex(20), { maxLength: 40 });

test('property: every member is found at its sorted position', () => {
  fc.assert(fc.property(shaSet, (shas) => {
    const { buf, sorted } = writeIdx(shas);
    sorted.forEach((s, i) => assert.equal(findInIndex(buf, s), i));
  }));
});

test('property: a sha that is not a member is not found', () => {
  fc.assert(fc.property(shaSet, hex(20), (shas, other) => {
    fc.pre(!shas.includes(other));
    assert.equal(findInIndex(writeIdx(shas).buf, other), -1);
  }));
});

test('sha256 ids use 32 byte names', () => {
  const ids = ['01'.repeat(32), 'fe'.repeat(32), '80'.repeat(32)];
  const { buf, sorted } = writeIdx(ids, 32);
  sorted.forEach((s, i) => assert.equal(findInIndex(buf, s, 32), i));
});

test('an index with a bad magic or version throws', () => {
  const { buf } = writeIdx(['aa'.repeat(20)]);
  const bad = Buffer.from(buf);
  bad.writeUInt32BE(1, 0);
  assert.throws(() => findInIndex(bad, 'aa'.repeat(20)), /pack index/);
  const old = Buffer.from(buf);
  old.writeUInt32BE(1, 4);
  assert.throws(() => findInIndex(old, 'aa'.repeat(20)), /pack index/);
  assert.throws(() => findInIndex(Buffer.alloc(10), 'aa'.repeat(20)), /pack index/);
});

test('finds the positions in an index that git wrote', () => {
  const dir = makeRepo();
  try {
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'second');
    git(dir, 'repack', '-q', '-a', '-d');
    const packs = join(dir, '.git', 'objects', 'pack');
    const idx = readFileSync(join(packs, readdirSync(packs).find((f) => f.endsWith('.idx'))));
    const listed = git(dir, 'show-index', { input: idx }).trim().split('\n').map((l) => l.split(' ')[1]).sort();
    assert.ok(listed.length >= 4);
    listed.forEach((sha, i) => assert.equal(findInIndex(idx, sha), i));
  } finally {
    removeDir(dir);
  }
});
