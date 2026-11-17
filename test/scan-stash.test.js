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

test('the untracked file from the third parent is in the files list', () => {
  assert.ok(fx.stash, 'the fixture drops a stash');
  const g = graves.find((x) => x.key === fx.stash.sha);
  assert.ok(g, 'the dropped stash is a grave');
  assert.equal(g.kind, 'dropped-stash');
  assert.equal(g.headline, 'Uncommitted changes on main');
  assert.equal(g.origin, 'main');
  assert.equal(g.killer, 'stash dropped');
  assert.equal(g.diedAt, null);
  assert.deepEqual(g.seenAt, { label: 'stashed at', at: fx.stash.stashedAt });
  const [p1, , p3] = git(fx.dir, 'rev-list', '--parents', '-1', fx.stash.sha).trim().split(' ').slice(1);
  assert.deepEqual(g.source.pairs, [[p1, fx.stash.sha, 'tracked'], [null, p3, 'untracked']]);
  const untracked = g.files.filter((f) => f.status === 'untracked').map((f) => f.path);
  assert.deepEqual(untracked, ['notes/refund-ideas.md']);
  assert.ok(!graves.some((x) => x.key === p3 || x.key === fx.stash.index), 'stash parents are not graves');
});
