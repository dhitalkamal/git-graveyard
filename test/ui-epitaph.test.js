import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { epitaphFor, atlasCell, LINES, WIDTH } from '../src/ui/epitaph.js';

const grave = (over = {}) => ({
  kind: 'lost-commits', headline: 'headline text',
  commits: [{ subject: 'log failed payments to the audit file' }, { subject: 'older' }], ...over,
});

test('[R12.1] [R12.2] a lost commit shows its newest commit subject, wrapped to at most 3 lines of 18 characters', () => {
  assert.deepEqual(epitaphFor(grave()), ['log failed', 'payments to the', 'audit file']);
  assert.equal(LINES, 3);
  assert.equal(WIDTH, 18);
});

test('[R12.1] other kinds and empty commits use the headline', () => {
  assert.deepEqual(epitaphFor(grave({ kind: 'dropped-stash', headline: 'Uncommitted changes on main' })), ['Uncommitted', 'changes on main']);
  assert.deepEqual(epitaphFor(grave({ kind: 'deleted-branch', commits: [], headline: 'short' })), ['short']);
  assert.deepEqual(epitaphFor(grave({ commits: [], headline: '' })), ['(no words)']);
});

test('[R12.2] a cut ends with ... and a long word is broken', () => {
  const long = epitaphFor(grave({ commits: [{ subject: 'one two three four five six seven eight nine ten eleven twelve' }] }));
  assert.equal(long.length, 3);
  assert.ok(long[2].endsWith('...'));
  assert.deepEqual(epitaphFor(grave({ commits: [{ subject: 'abcdefghijklmnopqrstuvwxyz' }] })), ['abcdefghijklmnopqr', 'stuvwxyz']);
});

test('[R12.3] property: always ASCII, at most 3 lines, each at most 18 characters, never empty', () => {
  fc.assert(fc.property(fc.string({ maxLength: 200, unit: 'binary' }), fc.boolean(), (text, lost) => {
    const lines = epitaphFor(lost ? grave({ commits: [{ subject: text }] }) : grave({ kind: 'ghost-file', headline: text }));
    assert.ok(lines.length >= 1 && lines.length <= 3);
    for (const l of lines) {
      assert.ok(l.length >= 1 && l.length <= 18, JSON.stringify(l));
      assert.match(l, /^[ -~]+$/);
      assert.equal(l, l.trim());
    }
  }));
});

test('[R12.3] atlas cells tile one texture without overlap', () => {
  assert.deepEqual(atlasCell(0, 16), { col: 0, row: 0, cols: 4, rows: 4 });
  assert.deepEqual(atlasCell(5, 16), { col: 1, row: 1, cols: 4, rows: 4 });
  assert.deepEqual(atlasCell(0, 1), { col: 0, row: 0, cols: 1, rows: 1 });
  fc.assert(fc.property(fc.integer({ min: 1, max: 300 }), (n) => {
    const seen = new Set();
    for (let i = 0; i < n; i += 1) {
      const c = atlasCell(i, n);
      assert.ok(c.col < c.cols && c.row < c.rows);
      seen.add(`${c.col},${c.row}`);
    }
    assert.equal(seen.size, n);
  }));
});
