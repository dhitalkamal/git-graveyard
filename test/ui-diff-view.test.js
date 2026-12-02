import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseUnified } from '../src/ui/diff-view.js';

const DIFF = [
  'diff --git a/a.txt b/a.txt',
  'index 1111111..2222222 100644',
  '--- a/a.txt',
  '+++ b/a.txt',
  '@@ -3,3 +3,4 @@ fn',
  ' keep',
  '-old',
  '+new',
  '+more',
  ' end',
  '\\ No newline at end of file',
  '',
].join('\n');

test('a one-hunk diff gives rows with old and new line numbers and kinds', () => {
  const rows = parseUnified(DIFF);
  assert.deepEqual(rows.map((r) => [r.kind, r.old, r.new, r.text]), [
    ['head', null, null, 'diff --git a/a.txt b/a.txt'],
    ['head', null, null, 'index 1111111..2222222 100644'],
    ['head', null, null, '--- a/a.txt'],
    ['head', null, null, '+++ b/a.txt'],
    ['hunk', null, null, '@@ -3,3 +3,4 @@ fn'],
    ['same', 3, 3, 'keep'],
    ['removed', 4, null, 'old'],
    ['added', null, 4, 'new'],
    ['added', null, 5, 'more'],
    ['same', 5, 6, 'end'],
    ['note', null, null, '\\ No newline at end of file'],
  ]);
});

test('an empty or null diff gives no rows', () => {
  assert.deepEqual(parseUnified(''), []);
  assert.deepEqual(parseUnified(null), []);
});

const hunk = fc.array(fc.constantFrom(' a', '-b', '+c'), { minLength: 1, maxLength: 12 });

test('property: numbers never go down; added rows have no old number; removed rows have no new number', () => {
  fc.assert(fc.property(fc.array(hunk, { minLength: 1, maxLength: 4 }), fc.integer({ min: 1, max: 500 }), (hunks, start) => {
    let o = start;
    let n = start;
    const text = ['diff --git a/x b/x', '--- a/x', '+++ b/x'];
    for (const h of hunks) {
      const oc = h.filter((l) => l[0] !== '+').length;
      const nc = h.filter((l) => l[0] !== '-').length;
      text.push(`@@ -${o},${oc} +${n},${nc} @@`, ...h);
      o += oc + 5;
      n += nc + 5;
    }
    const rows = parseUnified(`${text.join('\n')}\n`);
    assert.equal(rows.filter((r) => ['same', 'added', 'removed'].includes(r.kind)).length, hunks.flat().length);
    let lastOld = 0;
    let lastNew = 0;
    for (const r of rows) {
      if (r.kind === 'added') assert.equal(r.old, null);
      if (r.kind === 'removed') assert.equal(r.new, null);
      if (r.old !== null) { assert.ok(r.old > lastOld); lastOld = r.old; }
      if (r.new !== null) { assert.ok(r.new > lastNew); lastNew = r.new; }
    }
  }));
});
