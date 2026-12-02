import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { filterGraves, sortGraves, isBig, isDying } from '../src/filters.js';

const DAY = 86400000;
const grave = fc.record({
  key: fc.stringMatching(/^[0-9a-f]{8}$/),
  diedAt: fc.oneof(fc.constant(null), fc.integer({ min: 1, max: 1e12 })),
  seenAt: fc.oneof(fc.constant(null), fc.record({ label: fc.constant('stashed at'), at: fc.integer({ min: 1, max: 1e12 }) })),
  totals: fc.record({ files: fc.nat(30), added: fc.nat(300), removed: fc.nat(300) }),
  timeLeft: fc.record({ ms: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 40 * DAY })) }),
});
const graves = fc.array(grave, { maxLength: 25 });
const lines = (g) => g.totals.added + g.totals.removed;
const at = (g) => g.diedAt ?? g.seenAt?.at ?? 0;

test('big means 100 changed lines or 10 files', () => {
  const t = (files, added, removed) => ({ totals: { files, added, removed } });
  assert.equal(isBig(t(1, 60, 40)), true);
  assert.equal(isBig(t(10, 0, 0)), true);
  assert.equal(isBig(t(9, 50, 49)), false);
});

test('dying means 3 days or less, never is not dying', () => {
  const t = (ms) => ({ timeLeft: { ms } });
  assert.equal(isDying(t(3 * DAY)), true);
  assert.equal(isDying(t(3 * DAY + 1)), false);
  assert.equal(isDying(t(null)), false);
});

test('property: filters return a subset that passes, all filters together', () => {
  fc.assert(fc.property(graves, fc.boolean(), fc.boolean(), (gs, big, dying) => {
    const out = filterGraves(gs, { big, dying });
    assert.ok(out.every((g) => gs.includes(g)));
    assert.ok(out.every((g) => (!big || isBig(g)) && (!dying || isDying(g))));
    assert.equal(out.length, gs.filter((g) => (!big || isBig(g)) && (!dying || isDying(g))).length);
  }));
});

test('property: sort returns a permutation in order, never last for dying', () => {
  fc.assert(fc.property(graves, (gs) => {
    for (const mode of ['newest', 'dying', 'biggest']) {
      const out = sortGraves(gs, mode);
      assert.equal(out.length, gs.length);
      assert.deepEqual([...out].sort((a, b) => (a.key < b.key ? -1 : 1)).length, gs.length);
      assert.ok(gs.every((g) => out.includes(g)));
      for (let i = 1; i < out.length; i++) {
        const [a, b] = [out[i - 1], out[i]];
        if (mode === 'newest') assert.ok(at(a) >= at(b));
        if (mode === 'biggest') assert.ok(lines(a) > lines(b) || (lines(a) === lines(b) && a.totals.files >= b.totals.files));
        if (mode === 'dying') assert.ok(b.timeLeft.ms === null || (a.timeLeft.ms !== null && a.timeLeft.ms <= b.timeLeft.ms));
      }
    }
  }));
});

test('sort does not change its input and an unknown mode throws', () => {
  const gs = [{ diedAt: 1, totals: {}, timeLeft: {} }, { diedAt: 2, totals: {}, timeLeft: {} }];
  const copy = [...gs];
  sortGraves(gs, 'newest');
  assert.deepEqual(gs, copy);
  assert.throws(() => sortGraves(gs, 'oldest'), /sort/);
});

test('raised graves are dropped without all and kept with it', () => {
  const mk = (key, raisedOn) => ({ key, raisedOn, totals: { files: 20, added: 500, removed: 0 }, timeLeft: { ms: DAY }, diedAt: 1, seenAt: null });
  const list = [mk('a', null), mk('b', 'graveyard/x'), mk('c', null)];
  assert.deepEqual(filterGraves(list).map((g) => g.key), ['a', 'c']);
  assert.deepEqual(filterGraves(list, { all: true }).map((g) => g.key), ['a', 'b', 'c']);
  assert.deepEqual(filterGraves(list, { big: true }).map((g) => g.key), ['a', 'c']);
});

test('a raised grave never passes dying, and sort dying puts it with never', () => {
  const raised = { key: 'r', raisedOn: 'graveyard/x', timeLeft: { ms: 1000 } };
  const soon = { key: 's', raisedOn: null, timeLeft: { ms: 2000 } };
  const never = { key: 'n', raisedOn: null, timeLeft: { ms: null } };
  assert.equal(isDying(raised), false);
  assert.deepEqual(filterGraves([raised, soon], { all: true, dying: true }).map((g) => g.key), ['s']);
  assert.deepEqual(sortGraves([raised, never, soon], 'dying').map((g) => g.key), ['s', 'r', 'n']);
});
