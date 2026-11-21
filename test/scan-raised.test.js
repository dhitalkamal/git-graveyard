import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { revive } from '../src/revive.js';
import { scan } from '../src/scan.js';
import { makeLoggingGit } from './fixtures/logging-git.js';
import { withDisasters, NOW } from './fixtures/revive-helpers.js';
import { git, removeDir } from './fixtures/repo.js';

const bin = fileURLToPath(new URL('../bin/graveyard.js', import.meta.url));

// a branch whose tip carries the trailer, built by hand like revive would
export function handBranch(dir, name, key) {
  const tree = git(dir, 'rev-parse', 'HEAD^{tree}').trim();
  const msg = `graveyard: revive by hand\n\nGraveyard-Revived: ${key}\n`;
  const sha = git(dir, 'commit-tree', tree, '-p', 'HEAD', '-F', '-', { input: msg }).trim();
  git(dir, 'update-ref', `refs/heads/${name}`, sha);
  return sha;
}

test('scan marks a stash raised when a graveyard branch tip carries its trailer, using one extra for-each-ref', async () => {
  await withDisasters(async (fx) => {
    const shim = makeLoggingGit();
    try {
      const plain = await scan(fx.dir, { now: NOW, remotes: true, warn: () => {}, baseEnv: shim.baseEnv });
      const callsBefore = shim.calls().filter((c) => c.sub === 'for-each-ref');
      assert.equal(callsBefore.length, 2, 'liveRefs and the graveyard namespace');
      assert.ok(callsBefore.some((c) => c.argv.includes('refs/heads/graveyard/')));
      assert.ok(plain.every((g) => g.raisedOn === null), 'every record has raisedOn');
      handBranch(fx.dir, 'graveyard/dropped-stash-by-hand', fx.stash.sha);
      const after = await scan(fx.dir, { now: NOW, remotes: true, warn: () => {} });
      assert.equal(after.find((g) => g.key === fx.stash.sha).raisedOn, 'graveyard/dropped-stash-by-hand');
      assert.equal(after.filter((g) => g.raisedOn).length, 1);
    } finally { removeDir(shim.dir); }
  });
});

const keysOf = (graves) => new Set(graves.map((g) => g.key));
const rescan = (fx) => scan(fx.dir, { now: NOW, remotes: true, warn: () => {} });

test('after revive the 3-commit grave and the deleted branch grave are not listed even with --all', async () => {
  await withDisasters(async (fx, graves) => {
    for (const key of [fx.reset3.tip, fx.deleted.tip]) {
      assert.ok(keysOf(graves).has(key));
      await revive(fx.dir, graves.find((g) => g.key === key).id, { now: NOW, warn: () => {} });
    }
    const after = await rescan(fx);
    assert.equal(keysOf(after).has(fx.reset3.tip), false);
    assert.equal(keysOf(after).has(fx.deleted.tip), false);
    const { stdout } = spawnSync(process.execPath, [bin, 'scan', '--all', '--remotes'], { cwd: fx.dir, encoding: 'utf8' });
    assert.doesNotMatch(stdout, new RegExp(`c:${fx.reset3.tip.slice(0, 7)}|c:${fx.deleted.tip.slice(0, 7)}`));
  });
});

test('after revive the ghost blob is reachable and is not listed', async () => {
  await withDisasters(async (fx, graves) => {
    const ghost = graves.find((g) => g.key === fx.ghost.blob);
    assert.ok(ghost);
    const result = await revive(fx.dir, ghost.id, { now: NOW, warn: () => {} });
    assert.equal(git(fx.dir, 'rev-parse', `${result.target}:${result.path}`).trim(), fx.ghost.blob);
    assert.equal(git(fx.dir, 'fsck', '--unreachable', '--no-reflogs').includes(fx.ghost.blob), false);
    assert.equal(keysOf(await rescan(fx)).has(fx.ghost.blob), false);
  });
});
