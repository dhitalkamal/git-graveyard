import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { visualFor, MIN_H, MAX_H, SHAPES } from '../src/ui/visual.js';

const NOW = Date.UTC(2026, 10, 16, 12);
const DAY = 86400000;
const KINDS = ['lost-commits', 'deleted-branch', 'dropped-stash', 'ghost-file', 'ward-snapshot'];

const grave = (over = {}) => ({
  id: 'c:abc1234', kind: 'lost-commits', totals: { files: 1, added: 0, removed: 0 },
  timeLeft: { ms: null }, state: 'safe', ...over,
});
const withLines = (n) => grave({ totals: { files: 1, added: n, removed: 0 } });

const arbGrave = fc.record({
  id: fc.stringMatching(/^c:[0-9a-f]{7}$/),
  kind: fc.constantFrom(...KINDS),
  totals: fc.record({ files: fc.nat(50), added: fc.nat(100000), removed: fc.nat(100000) }),
  timeLeft: fc.record({ ms: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 90 * DAY })) }),
  state: fc.constantFrom('safe', 'dying', 'expired'),
  raisedOn: fc.oneof(fc.constant(undefined), fc.constant('graveyard/x')),
});

test('height at 0, 1, 100, 2000 and 10^6 lines is 0.8, then rising, then 3.2', () => {
  const h = [0, 1, 100, 2000, 1e6].map((n) => visualFor(withLines(n), NOW).height);
  assert.equal(h[0], MIN_H);
  assert.equal(MIN_H, 0.8);
  assert.ok(h[1] > h[0] && h[2] > h[1] && h[3] > h[2]);
  assert.equal(h[3], MAX_H);
  assert.equal(h[4], MAX_H);
  assert.equal(MAX_H, 3.2);
  assert.ok(Math.abs(h[2] - (0.8 + 2.4 * Math.log10(101) / Math.log10(2001))) < 1e-9);
});

test('the five kinds give the five shapes, and only ward sets shield', () => {
  const looks = KINDS.map((kind) => visualFor(grave({ kind }), NOW));
  assert.deepEqual(looks.map((l) => l.shape), ['slab', 'cross', 'urn', 'obelisk', 'shield']);
  assert.deepEqual(looks.map((l) => l.shield), [false, false, false, false, true]);
  assert.deepEqual([...SHAPES], ['slab', 'cross', 'urn', 'obelisk', 'shield']);
});

test('[R9.8] property: more lines never give a shorter stone', () => {
  fc.assert(fc.property(arbGrave, fc.nat(200000), (g, extra) => {
    const more = { ...g, totals: { ...g.totals, added: g.totals.added + extra } };
    assert.ok(visualFor(more, NOW).height >= visualFor(g, NOW).height);
  }));
});

test('[R9.8] property: the five kinds map to five distinct shapes', () => {
  fc.assert(fc.property(arbGrave, (g) => {
    const shapes = KINDS.map((kind) => visualFor({ ...g, kind }, NOW).shape);
    assert.equal(new Set(shapes).size, 5);
  }));
});
