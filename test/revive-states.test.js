import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revive } from '../src/revive.js';
import { detachedRepo } from './fixtures/repo-states.js';
import { snapshotState, compareState } from './fixtures/protected-state.js';
import { git, removeDir } from './fixtures/repo.js';

function ghostIn(dir, text = 'orphan\n', path = 'src/x.js') {
  const blob = git(dir, 'hash-object', '-w', '--stdin', { input: text }).trim();
  return { kind: 'ghost-file', key: blob, id: `g:${blob.slice(0, 7)}`, headline: 'Staged version', commits: [], files: [], guess: path ? { path, score: 90 } : null };
}

test('a ghost on a detached HEAD sits on the detached commit and HEAD does not move', async () => {
  const dir = detachedRepo();
  try {
    const ahead = git(dir, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'main moved on').trim();
    git(dir, 'update-ref', 'refs/heads/main', ahead);
    const grave = ghostIn(dir);
    const before = snapshotState(dir);
    const head = git(dir, 'rev-parse', 'HEAD').trim();
    const result = await revive(dir, grave.id, { scan: async () => [grave] });
    assert.equal(git(dir, 'rev-parse', `${result.target}^`).trim(), head);
    assert.deepEqual(compareState(before, snapshotState(dir), { newRefs: [`refs/heads/${result.branch}`] }), []);
    assert.notEqual(head, ahead);
    assert.equal(before.symbolicHead, '');
  } finally { removeDir(dir); }
});
