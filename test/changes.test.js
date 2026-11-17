import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseDiffTree } from '../src/changes.js';

const LETTER = { added: 'A', modified: 'M', deleted: 'D' };
const ZERO = '0'.repeat(40);

// writes what git diff-tree -z --raw --numstat prints: raw records, then numstat
function formatDiffTree(files) {
  const raw = files.map((f) => `:100644 100644 ${ZERO} ${ZERO} ${LETTER[f.status]}\0${f.path}\0`);
  const num = files.map((f) => `${f.binary ? '-' : f.added}\t${f.binary ? '-' : f.removed}\t${f.path}\0`);
  return raw.join('') + num.join('');
}

const path = fc.string({ minLength: 1, maxLength: 24 }).filter((p) => !p.includes('\0'));
const file = fc.oneof(
  fc.record({
    path, status: fc.constantFrom('added', 'modified', 'deleted'),
    added: fc.nat(100000), removed: fc.nat(100000), binary: fc.constant(false),
  }),
  fc.record({
    path, status: fc.constantFrom('added', 'modified', 'deleted'),
    added: fc.constant(0), removed: fc.constant(0), binary: fc.constant(true),
  }),
);

test('property: raw and numstat round trip, binary lines included', () => {
  fc.assert(fc.property(fc.array(file, { maxLength: 12 }), (files) => {
    assert.deepEqual(parseDiffTree(formatDiffTree(files)), files.map((f) => ({ ...f })));
  }));
});

test('parses a real record with a tab and a colon in the path', () => {
  const files = [
    { path: 'a\tb:c.txt', status: 'modified', added: 2, removed: 1, binary: false },
    { path: ':weird', status: 'added', added: 0, removed: 0, binary: true },
  ];
  assert.deepEqual(parseDiffTree(formatDiffTree(files)), files);
});

test('empty output has no files', () => {
  assert.deepEqual(parseDiffTree(''), []);
});

test('a type change counts as modified', () => {
  const out = `:100644 120000 ${ZERO} ${ZERO} T\0link\0` + '1\t1\tlink\0';
  assert.deepEqual(parseDiffTree(out), [{ path: 'link', status: 'modified', added: 1, removed: 1, binary: false }]);
});
