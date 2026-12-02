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
  graves = await scan(fx.dir, { now: NOW, remotes: true });
});
after(() => removeDir(fx.dir));

test("a commit in no reflog has killer 'reflog already expired'", () => {
  assert.ok(fx.dangling, 'the fixture has a dangling commit');
  const g = graves.find((x) => x.key === fx.dangling.sha);
  assert.ok(g, 'the dangling commit is a grave');
  assert.equal(g.kind, 'lost-commits');
  assert.equal(g.killer, 'reflog already expired');
  assert.equal(g.origin, null);
  assert.equal(g.diedAt, null);
  assert.deepEqual(g.seenAt, { label: 'committed at', at: fx.dangling.committedAt });
  assert.equal(g.headline, 'cherry-pick the shipping fix');
  assert.equal(g.commits.length, 1);
});

test('commits reachable from any reflog never take the expired path', () => {
  const expired = graves.filter((g) => g.killer === 'reflog already expired').map((g) => g.key);
  assert.deepEqual(expired, [fx.dangling.sha]);
});
