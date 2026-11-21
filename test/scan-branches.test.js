import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir, git } from './fixtures/repo.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let graves;

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW });
});
after(() => removeDir(fx.dir));

test("a deleted branch with 2 commits is one grave with killer 'branch feature/payments deleted'", () => {
  assert.ok(fx.deleted, 'the fixture deletes a branch');
  const g = graves.find((x) => x.key === fx.deleted.tip);
  assert.ok(g, 'the deleted branch grave is found');
  assert.equal(g.kind, 'deleted-branch');
  assert.equal(g.killer, 'branch feature/payments deleted');
  assert.equal(g.origin, 'feature/payments');
  assert.deepEqual(g.commits.map((c) => c.sha), fx.deleted.commits);
  assert.equal(g.diedAt, fx.deleted.lastSeen);
  assert.equal(g.diedAtLabel, 'last seen');
  assert.equal(g.headline, 'charge cards through the new client');
  const others = graves.filter((x) => x !== g).flatMap((x) => x.commits.map((c) => c.sha));
  for (const sha of fx.deleted.commits) assert.ok(!others.includes(sha), 'claimed once');
});

test('a branch that still exists is not a grave', () => {
  assert.equal(git(fx.dir, 'branch', '--list', 'feature/payments').trim(), '');
  assert.ok(!graves.some((g) => g.kind === 'deleted-branch' && g.origin === 'main'));
});
