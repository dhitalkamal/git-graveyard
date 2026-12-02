import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { groupChains, describeLost, splitLocal } from '../src/lost.js';
import { groupByRef } from '../src/reflog.js';

// node i may only have parents with a smaller index, so the graph is a DAG
const dag = fc.integer({ min: 1, max: 25 }).chain((n) => fc.tuple(
  ...Array.from({ length: n }, (_, i) => (i === 0
    ? fc.constant([])
    : fc.uniqueArray(fc.integer({ min: 0, max: i - 1 }), { maxLength: Math.min(2, i) }))),
)).map((parents) => new Map(parents.map((ps, i) => [`c${i}`, ps.map((p) => `c${p}`)])));

function reaches(nodes, from, to) {
  const stack = [from];
  const seen = new Set();
  while (stack.length) {
    const s = stack.pop();
    if (s === to) return true;
    if (seen.has(s) || !nodes.has(s)) continue;
    seen.add(s);
    stack.push(...nodes.get(s));
  }
  return false;
}

test('property: every lost commit lands in exactly one grave', () => {
  fc.assert(
    fc.property(dag, fc.array(fc.nat()), (nodes, picks) => {
      const keys = [...nodes.keys()];
      const first = picks.map((p) => keys[p % keys.length]);
      const groups = groupChains(nodes, first);
      const all = groups.flatMap((g) => g.commits);
      assert.equal(all.length, nodes.size);
      assert.equal(new Set(all).size, nodes.size);
      for (const g of groups) {
        assert.equal(g.commits[0], g.tip);
        for (const c of g.commits) assert.ok(reaches(nodes, g.tip, c));
      }
    }),
  );
});

test('a linear chain is one grave, newest first', () => {
  const nodes = new Map([['d', ['c']], ['c', ['b']], ['b', ['a']]]);
  assert.deepEqual(groupChains(nodes), [{ tip: 'd', commits: ['d', 'c', 'b'] }]);
});

test('a claimer listed first takes the shared commits', () => {
  const nodes = new Map([['x', ['b']], ['y', ['b']], ['b', []]]);
  assert.deepEqual(groupChains(nodes, ['y']), [
    { tip: 'y', commits: ['y', 'b'] },
    { tip: 'x', commits: ['x'] },
  ]);
});

const T = 1_700_000_000_000;
const e = (sha, ref, minutes, subject) => ({ sha, ref, time: T + minutes * 60000, subject });

function log(entries) {
  return groupByRef(entries.map((x, order) => ({ ...x, order })));
}

test('the killer is the next newer entry of the same reflog', () => {
  const byRef = log([
    e('base', 'HEAD', 90, 'reset: moving to HEAD~2'),
    e('base', 'refs/heads/main', 90, 'reset: moving to HEAD~2'),
    e('c2', 'HEAD', 60, 'commit: two'),
    e('c2', 'refs/heads/main', 60, 'commit: two'),
    e('c1', 'HEAD', 30, 'commit: one'),
    e('c1', 'refs/heads/main', 30, 'commit: one'),
  ]);
  const d = describeLost('c2', byRef, () => 'two');
  assert.deepEqual(d, {
    killer: 'reset: moving to HEAD~2', diedAt: T + 90 * 60000, origin: 'main', headline: 'two',
    ref: 'refs/heads/main',
  });
});

test('found only in HEAD, origin comes from the nearest older checkout', () => {
  const byRef = log([
    e('m', 'HEAD', 90, 'checkout: moving from 1234567890123456789012345678901234567890 to main'),
    e('x', 'HEAD', 60, 'commit (amend): fix'),
    e('y', 'HEAD', 50, 'commit: fix'),
    e('a', 'HEAD', 40, 'checkout: moving from main to topic'),
    e('m', 'HEAD', 30, 'checkout: moving from topic to main'),
  ]);
  const d = describeLost('y', byRef, () => 'fix');
  assert.equal(d.killer, 'commit (amend): fix');
  assert.equal(d.diedAt, T + 60 * 60000);
  assert.equal(d.origin, 'topic');
});

test('with no checkout entry the origin is null', () => {
  const byRef = log([e('b', 'HEAD', 20, 'rebase (finish): x'), e('a', 'HEAD', 10, 'commit: a')]);
  assert.equal(describeLost('a', byRef, () => 'a').origin, null);
});

test('property: a commit is local exactly when a local reflog commit reaches it inside the lost set', () => {
  fc.assert(
    fc.property(dag, fc.array(fc.nat(), { maxLength: 5 }), (nodes, picks) => {
      const keys = [...nodes.keys()];
      const seeds = picks.map((p) => keys[p % keys.length]);
      const { local, remote } = splitLocal(nodes, seeds);
      for (const sha of keys) {
        const reached = seeds.some((s) => reaches(nodes, s, sha));
        assert.equal(local.has(sha), reached);
        assert.equal(remote.has(sha), !reached);
      }
    }),
  );
});
