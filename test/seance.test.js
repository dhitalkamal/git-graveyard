import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { lineSet, jaccard, scoreAll, bestMatch } from '../src/seance.js';

const lineArb = fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h');
const text = fc.array(lineArb, { maxLength: 12 }).map((ls) => ls.join('\n'));
const files = fc.array(text, { maxLength: 6 }).map((ts) => ts.map((t, i) => ({ path: `f${i}`, lines: lineSet(t) })));

function naive(ghost, list) {
  return list.map((f) => jaccard(ghost, f.lines));
}

test('property: the inverted index gives the same scores as the naive loop', () => {
  fc.assert(
    fc.property(text, files, (g, list) => {
      const ghost = lineSet(g);
      assert.deepEqual(scoreAll(ghost, list), naive(ghost, list));
    }),
  );
});

test('property: Jaccard is symmetric, in [0, 1], 1 for equal sets, 0 for disjoint', () => {
  fc.assert(
    fc.property(text, text, (x, y) => {
      const a = lineSet(x);
      const b = lineSet(y);
      const j = jaccard(a, b);
      assert.equal(j, jaccard(b, a));
      assert.ok(j >= 0 && j <= 1);
      if (a.size) assert.equal(jaccard(a, new Set(a)), 1);
      if ([...a].every((l) => !b.has(l))) assert.equal(j, 0);
    }),
  );
});

test('property: trailing whitespace and empty lines do not change the line set', () => {
  fc.assert(
    fc.property(fc.array(lineArb, { maxLength: 10 }), fc.array(fc.constantFrom(' ', '\t', '  '), { maxLength: 10 }), (ls, pads) => {
      const plain = ls.join('\n');
      const padded = ls.map((l, i) => l + (pads[i] ?? '')).join('\n\n\n') + '\n   \n';
      assert.deepEqual(lineSet(padded), lineSet(plain));
    }),
  );
});

test('the best match must score 40 percent or more', () => {
  const list = [
    { path: 'src/a.js', lines: lineSet('one\ntwo\nthree\nfour\nfive') },
    { path: 'src/b.js', lines: lineSet('x\ny') },
  ];
  assert.deepEqual(bestMatch(lineSet('one\ntwo\nthree\nnew'), list), { path: 'src/a.js', score: 50 });
  assert.equal(bestMatch(lineSet('one\nzz\nyy\nww'), list), null);
});
