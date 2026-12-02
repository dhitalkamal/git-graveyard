import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortGraves, SORTS, isDying, isBig } from '../src/sort.js';
import * as filters from '../src/filters.js';

const g = (id, ms, lines, at) => ({ id, diedAt: at, seenAt: null, totals: { files: 1, added: lines, removed: 0 }, timeLeft: { ms } });

test('sortGraves orders newest, dying and biggest', () => {
  const gs = [g('a', 500, 5, 1), g('b', 100, 50, 3), g('c', null, 20, 2)];
  assert.deepEqual(sortGraves(gs, 'newest').map((x) => x.id), ['b', 'c', 'a']);
  assert.deepEqual(sortGraves(gs, 'dying').map((x) => x.id), ['b', 'a', 'c']);
  assert.deepEqual(sortGraves(gs, 'biggest').map((x) => x.id), ['b', 'c', 'a']);
  assert.deepEqual(SORTS, ['newest', 'dying', 'biggest']);
  assert.throws(() => sortGraves(gs, 'x'), /unknown sort x/);
});

test('filters.js still exports the same functions', () => {
  assert.equal(filters.sortGraves, sortGraves);
  assert.equal(filters.SORTS, SORTS);
  assert.equal(filters.isDying, isDying);
  assert.equal(filters.isBig, isBig);
});
