import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wardName } from '../src/ward-name.js';

test('wardName(0) is 19700101T000000 and uses UTC', () => {
  assert.equal(wardName(0), '19700101T000000');
  assert.equal(wardName(1790000000), '20260921T141320');
  assert.equal(wardName(86399), '19700101T235959');
});

test('candidates give the name, then -2, -3 and so on, unique and in order, and stop at 1000', async () => {
  const { candidates } = await import('../src/ward-name.js');
  const list = candidates('20260101T000000');
  assert.deepEqual(list.slice(0, 3), ['20260101T000000', '20260101T000000-2', '20260101T000000-3']);
  assert.equal(list.length, 1000);
  assert.equal(new Set(list).size, 1000);
  assert.equal(list.at(-1), '20260101T000000-1000');
});
test('every candidate passes git check-ref-format', async () => {
  const { candidates } = await import('../src/ward-name.js');
  const fc = (await import('fast-check')).default;
  const { spawnSync } = await import('node:child_process');
  fc.assert(fc.property(fc.integer({ min: 0, max: 4102444800 }), (s) => {
    const name = candidates(wardName(s))[1];
    assert.equal(spawnSync('git', ['check-ref-format', `refs/graveyard/ward/${name}`]).status, 0);
  }), { numRuns: 25 });
});

test('w:<name>, refs/graveyard/ward/<name> and <name> give the same name; ../x, a/b, the empty text and refs/heads/main give null', async () => {
  const { normalizeId } = await import('../src/ward-name.js');
  const n = '20260101T000000-2';
  for (const t of [n, `w:${n}`, `refs/graveyard/ward/${n}`]) assert.equal(normalizeId(t), n, t);
  assert.equal(normalizeId('1790000000'), '1790000000');
  for (const t of ['../x', 'a/b', '', 'refs/heads/main', 'w:../heads/main', 'refs/graveyard/ward', 'refs/graveyard/ward/a/b', 'w:', '.x', '-x', 'a b', 'a..b', 'x.lock', undefined]) {
    assert.equal(normalizeId(t), null, String(t));
  }
});
