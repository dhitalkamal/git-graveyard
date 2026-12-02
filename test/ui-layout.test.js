import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { layoutFor, gliding, glideAt } from '../src/ui/layout.js';
import { createStore } from '../src/ui/state.js';

const ids = (n) => Array.from({ length: n }, (_, i) => ({ id: `c:${String(i).padStart(7, '0')}` }));

test('the first 8 graves are in row 0, the front row nearest the camera', () => {
  const pos = layoutFor(ids(20));
  const rows = ids(20).map((g) => pos.get(g.id).row);
  assert.deepEqual(rows.slice(0, 8), Array(8).fill(0));
  assert.deepEqual(rows.slice(8, 16), Array(8).fill(1));
  assert.deepEqual(rows.slice(16), Array(4).fill(2));
  assert.ok(pos.get('c:0000000').z > pos.get('c:0000008').z, 'row 0 has the largest z');
});

test('columns are centred on x = 0, and an empty list gives an empty map', () => {
  const pos = layoutFor(ids(3));
  const xs = ids(3).map((g) => pos.get(g.id).x);
  assert.ok(Math.abs(xs[0] + xs[2]) < 1e-9);
  assert.equal(xs[1], 0);
  assert.equal(layoutFor([]).size, 0);
});

test('property: positions are distinct, rows never decrease with the index, same input same output', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 120 }), fc.integer({ min: 1, max: 12 }), (n, perRow) => {
    const gs = ids(n);
    const pos = layoutFor(gs, { perRow });
    assert.equal(pos.size, n);
    assert.equal(new Set([...pos.values()].map((p) => `${p.x},${p.z}`)).size, n);
    for (let i = 1; i < n; i += 1) assert.ok(pos.get(gs[i].id).row >= pos.get(gs[i - 1].id).row);
    assert.deepEqual([...layoutFor(gs, { perRow })], [...pos]);
    for (const p of pos.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
  }));
});

const g = (id, kind, at) => ({ id, kind, diedAt: at, seenAt: null, totals: { files: 1, added: at, removed: 0 }, timeLeft: { ms: null } });

test('[R6.2] [R6.4] a tab change gives only the shown graves new places, and a sort change moves every grave', () => {
  const s = createStore();
  s.load({ graves: [g('c:1', 'lost-commits', 1), g('c:2', 'lost-commits', 2), g('w:1', 'ward-snapshot', 3), g('c:3', 'lost-commits', 4)], generatedAt: 0 });
  const before = layoutFor(s.view());
  s.setTab('lost-commits');
  const tabbed = layoutFor(s.view());
  assert.deepEqual([...tabbed.keys()].sort(), ['c:1', 'c:2', 'c:3']);
  assert.deepEqual(gliding(before, tabbed).map((m) => m.id).sort(), ['c:1', 'c:2', 'c:3']);
  s.setTab('all');
  s.setSort('newest');
  const newest = layoutFor(s.view());
  s.setSort('biggest');
  const a = layoutFor(s.view());
  s.setSort('dying');
  const moves = gliding(newest, layoutFor(s.view()));
  assert.ok(moves.length >= 2, 'a different order moves stones');
  assert.deepEqual(gliding(newest, a), [], 'the same order moves nothing');
});

test('glideAt eases from the old place to the new one and ends on it', () => {
  const m = { id: 'x', from: { x: 0, z: 0 }, to: { x: 10, z: -4 } };
  assert.deepEqual(glideAt(m, 0), { x: 0, z: 0 });
  assert.deepEqual(glideAt(m, 1), { x: 10, z: -4 });
  assert.deepEqual(glideAt(m, 2), { x: 10, z: -4 });
  const half = glideAt(m, 0.5);
  assert.ok(half.x > 5 && half.x < 10, 'ease-out is past halfway at half time');
});

test('property: glideAt never leaves the line between the two places', () => {
  const pt = fc.record({ x: fc.integer({ min: -50, max: 50 }), z: fc.integer({ min: -50, max: 50 }) });
  fc.assert(fc.property(pt, pt, fc.double({ min: 0, max: 1, noNaN: true }), (from, to, t) => {
    const p = glideAt({ id: 'x', from, to }, t);
    assert.ok(p.x >= Math.min(from.x, to.x) - 1e-9 && p.x <= Math.max(from.x, to.x) + 1e-9);
    assert.ok(p.z >= Math.min(from.z, to.z) - 1e-9 && p.z <= Math.max(from.z, to.z) + 1e-9);
  }));
});
