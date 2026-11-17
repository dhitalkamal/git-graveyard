import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { groupChains } from '../src/lost.js';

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
