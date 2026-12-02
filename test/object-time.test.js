import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { scan } from '../src/scan.js';
import { openRepo } from '../src/repo.js';
import { openObjectClock } from '../src/object-time.js';
import { buildDisasters, DAY, MINUTE } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

const NOW = Date.UTC(2026, 10, 16, 12);
const PRUNE = 14 * DAY;
const made = [];

function build(packed) {
  const fx = buildDisasters({ now: NOW, packed });
  made.push(fx.dir);
  return fx;
}
after(() => made.forEach(removeDir));

const packFiles = (fx) => readdirSync(join(fx.dir, '.git', 'objects', 'pack'));

test('in cruft mode the ghost\'s clock comes from .mtimes and is not rough', async () => {
  const fx = build('cruft');
  assert.ok(packFiles(fx).some((f) => f.endsWith('.mtimes')), 'repack --cruft wrote a .mtimes file');
  const graves = await scan(fx.dir, { now: NOW });
  const ghost = graves.find((g) => g.key === fx.ghost.blob);
  assert.deepEqual(ghost.timeLeft, { ms: fx.ghost.stagedAt + PRUNE - NOW, clock: 'cruft', rough: false, estimate: true });
  assert.equal(ghost.state, 'dying');
  const stash = graves.find((g) => g.key === fx.stash.sha);
  assert.equal(stash.timeLeft.ms, fx.stash.stashedAt + PRUNE - NOW);
  assert.equal(stash.timeLeft.clock, 'cruft');
});

test('in plain pack mode there is no .mtimes and the clock is the pack file, rough', async () => {
  const fx = build('plain');
  const files = packFiles(fx);
  assert.ok(files.some((f) => f.endsWith('.pack')) && !files.some((f) => f.endsWith('.mtimes')));
  const graves = await scan(fx.dir, { now: NOW });
  const ghost = graves.find((g) => g.key === fx.ghost.blob);
  const pack = files.find((f) => f.endsWith('.pack'));
  const start = statSync(join(fx.dir, '.git', 'objects', 'pack', pack)).mtimeMs;
  assert.equal(ghost.timeLeft.clock, 'pack');
  assert.equal(ghost.timeLeft.rough, true);
  assert.ok(Math.abs(ghost.timeLeft.ms - (start + PRUNE - NOW)) < 1000);
});

test('a loose object uses its own mtime', async () => {
  const fx = build('none');
  const graves = await scan(fx.dir, { now: NOW });
  const ghost = graves.find((g) => g.key === fx.ghost.blob);
  assert.deepEqual(ghost.timeLeft, { ms: 2 * DAY, clock: 'object', rough: false, estimate: true });
  const dangling = graves.find((g) => g.key === fx.dangling.sha);
  assert.deepEqual(dangling.timeLeft.ms, 9 * DAY);
  assert.equal(dangling.state, 'fading');
});

test('reflog graves count from the newest reflog entry that names a commit', async () => {
  const fx = build('none');
  const graves = await scan(fx.dir, { now: NOW });
  const reset3 = graves.find((g) => g.key === fx.reset3.tip);
  assert.deepEqual(reset3.timeLeft, {
    ms: fx.reset3.committedAt + 20 * MINUTE + 30 * DAY - NOW, clock: 'reflog', rough: false, estimate: true,
  });
  assert.equal(reset3.state, 'dying');
  assert.equal(graves.find((g) => g.key === fx.refactor.tip).state, 'fading');
  assert.equal(graves.find((g) => g.key === fx.deleted.tip).state, 'fresh');
  assert.equal(graves.find((g) => g.key === fx.stash.sha).state, 'fresh');
});

test('an object found in no pack and not loose has no clock', async () => {
  const fx = build('none');
  const clock = openObjectClock(await openRepo(fx.dir));
  assert.equal(clock('0'.repeat(40)), null);
});
