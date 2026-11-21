import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { openRepo } from '../src/repo.js';
import { liveRefs, parseWorktreeHeads } from '../src/refs.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

test('includes the HEAD of a detached linked worktree', async () => {
  const repo = makeRepo();
  try {
    const wt = join(repo, 'wt');
    git(repo, 'worktree', 'add', '-q', '--detach', wt);
    writeFileSync(join(wt, 'b.txt'), 'b\n');
    git(wt, 'add', 'b.txt');
    git(wt, 'commit', '-q', '-m', 'only in the worktree');
    const sha = git(wt, 'rev-parse', 'HEAD').trim();
    const live = await liveRefs(await openRepo(repo));
    assert.ok(live.shas.has(sha));
    assert.ok(!live.refs.some((r) => r.sha === sha), 'no ref under refs/ names it');
  } finally {
    removeDir(repo);
  }
});

test('peels annotated tags and lists branches, HEAD and ward refs', async () => {
  const repo = makeRepo();
  try {
    const head = git(repo, 'rev-parse', 'HEAD').trim();
    git(repo, 'tag', '-a', '-m', 'v1', 'v1');
    git(repo, 'update-ref', 'refs/graveyard/ward/1700000000', head);
    const live = await liveRefs(await openRepo(repo));
    const tag = live.refs.find((r) => r.name === 'refs/tags/v1');
    assert.notEqual(tag.sha, head);
    assert.ok(live.shas.has(head) && live.shas.has(tag.sha));
    assert.ok(live.branches.has('main'));
    assert.equal(live.head, head);
    assert.deepEqual(live.wards, [{ name: 'refs/graveyard/ward/1700000000', sha: head }]);
  } finally {
    removeDir(repo);
  }
});

test('an unborn HEAD gives no shas', async () => {
  const repo = makeRepo();
  try {
    git(repo, 'switch', '-q', '--orphan', 'empty');
    const live = await liveRefs(await openRepo(repo));
    assert.equal(live.head, null);
    assert.ok(live.branches.has('main'));
  } finally {
    removeDir(repo);
  }
});

test('an unborn worktree HEAD of all zeros is not a live sha', () => {
  const out = `worktree /a\nHEAD ${'0'.repeat(40)}\nbranch refs/heads/limbo\n\nworktree /b\nHEAD ${'1'.repeat(40)}\ndetached\n\nworktree /c\nHEAD ${'0'.repeat(64)}\n`;
  assert.deepEqual(parseWorktreeHeads(out), ['1'.repeat(40)]);
});
