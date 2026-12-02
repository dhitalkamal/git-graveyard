import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { createStore, TABS, listKey } from '../src/ui/state.js';
import { sortGraves } from '../src/sort.js';

const DAY = 86400000;
const g = (id, kind, over = {}) => ({
  id, kind, diedAt: null, seenAt: null, totals: { files: 1, added: 1, removed: 0 }, timeLeft: { ms: null }, ...over,
});
const sample = () => [
  g('c:1', 'lost-commits'), g('w:a', 'ward-snapshot'), g('w:b', 'ward-snapshot'), g('s:1', 'dropped-stash'),
];

test('tab ward shows only ward graves and counts per tab', () => {
  const s = createStore();
  s.load({ graves: sample(), generatedAt: 5 });
  s.setTab('ward-snapshot');
  assert.deepEqual(s.view().map((x) => x.id).sort(), ['w:a', 'w:b']);
  assert.deepEqual(s.counts(), {
    all: 4, 'lost-commits': 1, 'deleted-branch': 0, 'dropped-stash': 1, 'ghost-file': 0, 'ward-snapshot': 2,
  });
  assert.deepEqual(TABS, ['all', 'lost-commits', 'deleted-branch', 'dropped-stash', 'ghost-file', 'ward-snapshot']);
  assert.equal(s.get().generatedAt, 5);
});

test('changing the tab closes the panel when the picked grave is gone, and keeps it when shown', () => {
  const s = createStore();
  s.load({ graves: sample(), generatedAt: 0 });
  s.pick('w:a');
  s.setTab('ward-snapshot');
  assert.equal(s.get().picked, 'w:a');
  s.setSort('biggest');
  assert.equal(s.get().picked, 'w:a');
  s.setTab('lost-commits');
  assert.equal(s.get().picked, null);
});

test('subscribers hear every change, and an unknown tab or sort is refused', () => {
  const s = createStore();
  const seen = [];
  s.subscribe((st) => seen.push(st.tab));
  s.load({ graves: sample(), generatedAt: 0 });
  s.setTab('ghost-file');
  assert.deepEqual(seen, ['all', 'ghost-file']);
  assert.throws(() => s.setTab('x'), /unknown tab x/);
  assert.throws(() => s.setSort('x'), /unknown sort x/);
});

test('markRaised marks the grave raised on its branch', () => {
  const s = createStore();
  s.load({ graves: sample(), generatedAt: 0 });
  s.markRaised('c:1', 'graveyard/lost-commits-1');
  const x = s.get().graves.find((y) => y.id === 'c:1');
  assert.deepEqual([x.raisedOn, x.state], ['graveyard/lost-commits-1', 'raised']);
});

const arb = fc.array(fc.record({
  kind: fc.constantFrom('lost-commits', 'dropped-stash', 'ward-snapshot'),
  diedAt: fc.oneof(fc.constant(null), fc.integer({ min: 1, max: 1e12 })),
  seenAt: fc.constant(null),
  totals: fc.record({ files: fc.nat(20), added: fc.nat(500), removed: fc.nat(500) }),
  timeLeft: fc.record({ ms: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 40 * DAY })) }),
}), { maxLength: 30 }).map((xs) => xs.map((x, i) => ({ ...x, id: `c:${i}` })));

test('[R6.3] property: view order equals sortGraves for newest, dying and biggest', () => {
  fc.assert(fc.property(arb, fc.constantFrom('newest', 'dying', 'biggest'), (graves, sort) => {
    const s = createStore();
    s.load({ graves, generatedAt: 0 });
    s.setSort(sort);
    assert.deepEqual(s.view().map((x) => x.id), sortGraves(graves, sort).map((x) => x.id));
  }));
});

test('[R6.6] the store never touches storage, cookies or the url', () => {
  const text = readFileSync(new URL('../src/ui/state.js', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /localStorage|sessionStorage|document\.cookie|location|history\.|indexedDB|fetch\(/);
});

test('[R7.1] Down from the last row stays on it; Home goes to row 0; Escape closes the panel', () => {
  assert.deepEqual(listKey('ArrowDown', { index: 3, count: 4 }), { index: 3 });
  assert.deepEqual(listKey('ArrowDown', { index: 1, count: 4 }), { index: 2 });
  assert.deepEqual(listKey('ArrowUp', { index: 0, count: 4 }), { index: 0 });
  assert.deepEqual(listKey('ArrowUp', { index: 2, count: 4 }), { index: 1 });
  assert.deepEqual(listKey('Home', { index: 3, count: 4 }), { index: 0 });
  assert.deepEqual(listKey('End', { index: 0, count: 4 }), { index: 3 });
  assert.deepEqual(listKey('Enter', { index: 2, count: 4 }), { index: 2, action: 'open' });
  assert.deepEqual(listKey('Escape', { index: 2, count: 4 }), { index: 2, action: 'close' });
  assert.equal(listKey('a', { index: 2, count: 4 }), null);
  assert.equal(listKey('ArrowDown', { index: 0, count: 0 }), null);
});

test('[R7.1] property: the index always stays inside the list', () => {
  const keys = fc.constantFrom('ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', 'Escape');
  fc.assert(fc.property(fc.integer({ min: 1, max: 50 }), fc.array(keys, { maxLength: 30 }), (count, seq) => {
    let index = 0;
    for (const k of seq) {
      index = listKey(k, { index, count }).index;
      assert.ok(index >= 0 && index < count);
    }
  }));
});
