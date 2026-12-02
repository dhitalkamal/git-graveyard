import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { layoutFor } from '../src/ui/layout.js';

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
