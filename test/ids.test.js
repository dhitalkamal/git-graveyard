import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { assignIds, resolveGrave } from '../src/ids.js';

const KINDS = ['lost-commits', 'deleted-branch', 'dropped-stash', 'ghost-file'];
const hex = (n) => fc.stringMatching(new RegExp(`^[0-9a-f]{${n}}$`));
// half of the shas share a 7 char prefix, so ids must lengthen
const sha = fc.oneof(hex(40), hex(33).map((t) => `abcdef0${t}`), hex(31).map((t) => `abcdef01${t}`));
const graves = fc.uniqueArray(sha, { maxLength: 30 }).chain((keys) => fc.tuple(
  fc.constant(keys), fc.array(fc.constantFrom(...KINDS), { minLength: keys.length, maxLength: keys.length }),
)).map(([keys, kinds]) => keys.map((key, i) => ({ key, kind: kinds[i] })));

test('property: ids are unique for sha sets with shared 7-char prefixes', () => {
  fc.assert(fc.property(graves, (gs) => {
    assignIds(gs);
    assert.equal(new Set(gs.map((g) => g.id)).size, gs.length);
    for (const g of gs) assert.match(g.id, /^[csg]:[0-9a-f]{7,40}$/);
  }));
});

test('ids use c for lost and deleted, s for stash, g for ghost', () => {
  const gs = [
    { key: 'a'.repeat(40), kind: 'lost-commits' }, { key: 'b'.repeat(40), kind: 'deleted-branch' },
    { key: 'c'.repeat(40), kind: 'dropped-stash' }, { key: 'd'.repeat(40), kind: 'ghost-file' },
  ];
  assignIds(gs);
  assert.deepEqual(gs.map((g) => g.id), ['c:aaaaaaa', 'c:bbbbbbb', 's:ccccccc', 'g:ddddddd']);
});

test('two graves with the same 7 chars both get longer ids', () => {
  const gs = [{ key: `abcdef01${'1'.repeat(32)}`, kind: 'lost-commits' }, { key: `abcdef02${'2'.repeat(32)}`, kind: 'lost-commits' }];
  assignIds(gs);
  assert.deepEqual(gs.map((g) => g.id), ['c:abcdef01', 'c:abcdef02']);
});

test('a ward keeps its w: id', () => {
  const gs = [{ key: 'e'.repeat(40), kind: 'ward-snapshot', id: 'w:1700000000' }];
  assignIds(gs);
  assert.equal(gs[0].id, 'w:1700000000');
});

test('property: every id and every unique prefix resolves to its grave', () => {
  fc.assert(fc.property(graves, fc.integer({ min: 4, max: 40 }), (gs, len) => {
    assignIds(gs);
    for (const g of gs) {
      assert.equal(resolveGrave(gs, g.id).grave, g);
      const prefix = g.key.slice(0, len);
      const matches = gs.filter((x) => x.key.startsWith(prefix));
      const got = resolveGrave(gs, prefix);
      if (matches.length === 1) assert.equal(got.grave, g);
      else assert.equal(got.grave, undefined);
    }
  }));
});

test('a prefix with the kind letter only matches that kind', () => {
  const gs = [{ key: 'aaaa1'.padEnd(40, '0'), kind: 'lost-commits' }, { key: 'aaaa2'.padEnd(40, '0'), kind: 'ghost-file' }];
  assignIds(gs);
  assert.equal(resolveGrave(gs, 'g:aaaa').grave, gs[1]);
  assert.equal(resolveGrave(gs, 'c:aaaa').grave, gs[0]);
  const both = resolveGrave(gs, 'aaaa');
  assert.equal(both.grave, undefined);
  assert.equal(both.reason, 'ambiguous');
  assert.deepEqual(both.matches, gs.map((g) => g.id));
});

test('no match, too short, and not hex are reported as none', () => {
  const gs = [{ key: 'abcd'.padEnd(40, '0'), kind: 'lost-commits' }];
  assignIds(gs);
  for (const text of ['ffff', 'abc', 'c:abc', 'zzzz', '']) assert.equal(resolveGrave(gs, text).reason, 'none', text);
});
