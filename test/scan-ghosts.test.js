import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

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
