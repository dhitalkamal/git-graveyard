import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { visualFor, MIN_H, MAX_H, MAX_LEAN, SHAPES } from '../src/ui/visual.js';
import { isDying } from '../src/sort.js';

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

const left = (ms, over = {}) => grave({ timeLeft: { ms }, ...over });

test('null time left gives crack 0 and lean 0; 0 left gives crack 1 and the max lean', () => {
  assert.deepEqual([visualFor(left(null), NOW).crack, visualFor(left(null), NOW).lean], [0, 0]);
  assert.deepEqual([visualFor(left(0), NOW).crack, visualFor(left(0), NOW).lean], [1, MAX_LEAN]);
  assert.deepEqual([visualFor(left(30 * DAY), NOW).crack, visualFor(left(60 * DAY), NOW).lean], [0, 0]);
  assert.equal(visualFor(left(15 * DAY), NOW).crack, 0.5);
  assert.equal(visualFor(left(Number.NaN), NOW).crack, 0);
  assert.equal(MAX_LEAN, 0.28);
});

test('pulse agrees with isDying and sets the danger tint', () => {
  assert.equal(visualFor(left(3 * DAY), NOW).pulse, true);
  assert.equal(visualFor(left(3 * DAY + 1), NOW).pulse, false);
  assert.equal(visualFor(left(null), NOW).pulse, false);
  assert.equal(visualFor(left(DAY), NOW).tint, 'danger');
});

test('tint order is danger, then warn, then ward, then none', () => {
  assert.equal(visualFor(left(10 * DAY), NOW).tint, 'warn');
  assert.equal(visualFor(left(10 * DAY, { kind: 'ward-snapshot' }), NOW).tint, 'warn');
  assert.equal(visualFor(left(null, { kind: 'ward-snapshot' }), NOW).tint, 'ward');
  assert.equal(visualFor(left(DAY, { kind: 'ward-snapshot' }), NOW).tint, 'danger');
  assert.equal(visualFor(left(29 * DAY), NOW).tint, 'none');
});

test('[R9.8] property: less time left never gives less crack or less lean', () => {
  const ms = fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 90 * DAY }));
  fc.assert(fc.property(arbGrave, ms, ms, (g, a, b) => {
    const inf = (x) => (x === null ? Infinity : x);
    const [less, more] = inf(a) <= inf(b) ? [a, b] : [b, a];
    const lo = visualFor({ ...g, raisedOn: undefined, timeLeft: { ms: less } }, NOW);
    const hi = visualFor({ ...g, raisedOn: undefined, timeLeft: { ms: more } }, NOW);
    assert.ok(lo.crack >= hi.crack && lo.lean >= hi.lean);
  }));
});

test('[R9.5] property: pulse is isDying for graves not raised', () => {
  fc.assert(fc.property(arbGrave, (g) => {
    const h = { ...g, raisedOn: undefined };
    assert.equal(visualFor(h, NOW).pulse, isDying(h));
  }));
});
