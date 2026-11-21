import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/scan.js';
import { makeLoggingGit } from './fixtures/logging-git.js';
import { withDisasters, NOW } from './fixtures/revive-helpers.js';
import { git, removeDir } from './fixtures/repo.js';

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
