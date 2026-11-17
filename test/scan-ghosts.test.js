import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir, makeRepo, git } from './fixtures/repo.js';
import { readCounts } from '../src/batch.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let graves;

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW });
});
after(() => removeDir(fx.dir));

test('the discarded edit is a ghost of its file with its score', () => {
  assert.ok(fx.ghost, 'the fixture stages and discards an edit');
  const ghosts = graves.filter((g) => g.kind === 'ghost-file');
  assert.deepEqual(ghosts.map((g) => g.key), [fx.ghost.blob], 'only the discarded edit is a ghost');
  const [g] = ghosts;
  assert.deepEqual(g.guess, { path: 'src/cart.js', score: 75 });
  assert.equal(g.headline, 'Staged version of src/cart.js (75 percent match)');
  assert.equal(g.killer, 'never committed');
  assert.equal(g.origin, null);
  assert.equal(g.diedAt, null);
  assert.deepEqual(g.seenAt, { label: 'staged at', at: fx.ghost.stagedAt });
});

test('with ghosts off no tree object is requested from the batch', async () => {
  const repo = makeRepo();
  try {
    const blob = git(repo, 'hash-object', '-w', '--stdin', { input: 'kept in a lost tree\n' }).trim();
    git(repo, 'mktree', { input: `100644 blob ${blob}\tlost.txt\n` });
    git(repo, 'hash-object', '-w', '--stdin', { input: 'a ghost\n' });
    const before = readCounts().tree;
    const off = await scan(repo, { ghosts: false });
    assert.equal(readCounts().tree - before, 0);
    assert.ok(!off.some((g) => g.kind === 'ghost-file'));
    const mid = readCounts().tree;
    const on = await scan(repo);
    assert.ok(readCounts().tree - mid >= 1);
    assert.equal(on.filter((g) => g.kind === 'ghost-file').length, 1);
  } finally {
    removeDir(repo);
  }
});
