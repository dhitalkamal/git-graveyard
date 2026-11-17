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
