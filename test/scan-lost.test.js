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

const byTip = (sha) => graves.find((g) => g.key === sha);

test('one reset --hard HEAD~3 is one grave with 3 commits', () => {
  const g = byTip(fx.reset3.tip);
  assert.ok(g, 'the reset grave is found');
  assert.equal(g.kind, 'lost-commits');
  assert.deepEqual(g.commits.map((c) => c.sha), fx.reset3.commits);
  assert.equal(g.killer, 'reset: moving to HEAD~3');
  assert.equal(g.diedAt, fx.reset3.killedAt);
  assert.notEqual(g.diedAt, g.commits[0].date, 'died-at is not the commit date');
  assert.equal(g.origin, 'main');
  assert.equal(g.headline, 'log failed payments');
  assert.equal(g.commits[0].author, 'Grave Digger');
  const inOtherGraves = graves.filter((x) => x !== g).flatMap((x) => x.commits.map((c) => c.sha));
  for (const sha of fx.reset3.commits) assert.ok(!inOtherGraves.includes(sha));
});

test('the dropped refactor is one grave with 12 files', () => {
  const g = byTip(fx.refactor?.tip);
  assert.ok(g, 'the refactor grave is found');
  assert.equal(g.commits.length, 1);
  assert.equal(g.killer, 'reset: moving to HEAD~1');
  assert.equal(g.diedAt, fx.refactor.killedAt);
  const files = git(fx.dir, 'diff-tree', '-r', '--name-only', '--no-commit-id', fx.refactor.tip).trim().split('\n');
  assert.equal(files.length, 12);
});

test('a commit checked out only in a linked worktree is not a grave', () => {
  assert.ok(fx.worktree, 'the fixture has a linked worktree');
  const { sha, path } = fx.worktree;
  assert.equal(git(path, 'rev-parse', 'HEAD').trim(), sha);
  assert.ok(!graves.some((g) => g.commits.some((c) => c.sha === sha)));
  assert.equal(git(fx.dir, 'status', '--porcelain').trim(), '', 'the worktree folder is excluded');
});

test('a force-pushed remote commit is not a grave by default', async () => {
  assert.ok(fx.remote, 'the fixture has a force-pushed remote');
  assert.ok(!graves.some((g) => g.commits.some((c) => c.sha === fx.remote.lost)));
  const withRemotes = await scan(fx.dir, { now: NOW, remotes: true });
  const g = withRemotes.find((x) => x.key === fx.remote.lost);
  assert.ok(g, 'with remotes on it is a grave');
  assert.equal(g.kind, 'lost-commits');
  assert.equal(g.origin, 'origin/feature');
  assert.equal(g.killer, 'fetch: forced-update');
  assert.equal(g.diedAt, fx.remote.killedAt);
});
