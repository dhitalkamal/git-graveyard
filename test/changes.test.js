import assert from 'node:assert/strict';
import fc from 'fast-check';
import { test, before, after } from 'node:test';
import { parseDiffTree } from '../src/changes.js';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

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

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let graves;
const find = (key) => graves.find((g) => g.key === key);

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW });
});
after(() => removeDir(fx.dir));

test('the stash totals count tracked and untracked files', () => {
  const g = find(fx.stash.sha);
  assert.deepEqual(g.totals, { files: 2, added: 5, removed: 1 });
  const byPath = Object.fromEntries(g.files.map((f) => [f.path, f]));
  assert.deepEqual(byPath['src/cart.js'], { path: 'src/cart.js', status: 'modified', added: 1, removed: 1, binary: false });
  assert.deepEqual(byPath['notes/refund-ideas.md'], { path: 'notes/refund-ideas.md', status: 'untracked', added: 4, removed: 0, binary: false });
});

test('a lost chain counts the files of all its commits', () => {
  assert.deepEqual(find(fx.reset3.tip).totals, { files: 2, added: 6, removed: 0 });
  assert.deepEqual(find(fx.refactor.tip).totals, { files: 12, added: 144, removed: 0 });
});

test('a deleted branch counts its files', () => {
  const g = find(fx.deleted.tip);
  assert.deepEqual(g.totals, { files: 2, added: 5, removed: 0 });
  assert.deepEqual(g.files.map((f) => [f.path, f.status]), [['src/card.js', 'added'], ['src/cart.js', 'modified']]);
});

test('a dangling commit lists the file it adds', () => {
  const f = find(fx.dangling.sha).files.find((x) => x.path === 'shipping.js');
  assert.deepEqual(f, { path: 'shipping.js', status: 'added', added: 1, removed: 0, binary: false });
});

test('a ghost counts its lines against the guessed file', () => {
  const g = find(fx.ghost.blob);
  assert.deepEqual(g.files, [{ path: 'src/cart.js', status: 'modified', added: 1, removed: 0, binary: false }]);
  assert.deepEqual(g.totals, { files: 1, added: 1, removed: 0 });
});

test('every grave has totals that add up its files', () => {
  for (const g of graves) {
    assert.equal(g.totals.files, g.files.length, g.key);
    assert.equal(g.totals.added, g.files.reduce((n, f) => n + f.added, 0), g.key);
    assert.equal(g.totals.removed, g.files.reduce((n, f) => n + f.removed, 0), g.key);
  }
});
