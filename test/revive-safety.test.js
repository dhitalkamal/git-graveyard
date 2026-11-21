import { test } from 'node:test';
import { chmodSync, existsSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import assert from 'node:assert/strict';
import { revive } from '../src/revive.js';
import { makeLoggingGit } from './fixtures/logging-git.js';
import { snapshotState, compareState } from './fixtures/protected-state.js';
import { git, makeDir, removeDir } from './fixtures/repo.js';
import { NOW, allObjects, countObjects, reviveChecked, withDisasters } from './fixtures/revive-helpers.js';

test('the temp directory is gone after success and after a failure', async () => {
  await withDisasters(async (fx, graves) => {
    const tmp = makeDir('graveyard-tmproot-');
    try {
      git(fx.dir, 'branch', 'graveyard');
      const ghost = graves.find((g) => g.key === fx.ghost.blob);
      await assert.rejects(() => revive(fx.dir, ghost.id, { now: NOW, warn: () => {}, tmpdir: tmp }), { name: 'BranchBlocked' });
      assert.deepEqual(readdirSync(tmp), []);
      git(fx.dir, 'branch', '-q', '-d', 'graveyard');
      const stash = graves.find((g) => g.key === fx.stash.sha);
      await revive(fx.dir, stash.id, { now: NOW, warn: () => {}, tmpdir: tmp });
      assert.deepEqual(readdirSync(tmp), []);
    } finally { removeDir(tmp); }
  });
});

test('[R5.1] HEAD, index bytes, status and refs are unchanged for every kind', async () => {
  await withDisasters(async (fx, graves) => {
    const keys = [fx.reset3.tip, fx.deleted.tip, fx.ward.sha, fx.stash.sha, fx.ghost.blob];
    for (const key of keys) {
      const grave = graves.find((g) => g.key === key);
      assert.ok(grave, key);
      await reviveChecked(fx, grave);
    }
    assert.equal(git(fx.dir, 'branch', '--list', 'graveyard/*').trim().split('\n').length, 5);
  });
});

test('[R5.9] BranchBlocked after the stash commit was built leaves protected state and the recovery objects', async () => {
  await withDisasters(async (fx, graves) => {
    git(fx.dir, 'branch', 'graveyard');
    const grave = graves.find((g) => g.key === fx.stash.sha);
    const before = snapshotState(fx.dir);
    const objects = git(fx.dir, 'rev-list', '--objects', '--all').split('\n').length;
    const looseBefore = countObjects(fx.dir);
    await assert.rejects(() => revive(fx.dir, grave.id, { now: NOW, warn: () => {} }), { name: 'BranchBlocked' });
    assert.deepEqual(compareState(before, snapshotState(fx.dir)), []);
    assert.equal(git(fx.dir, 'rev-list', '--objects', '--all').split('\n').length, objects);
    assert.ok(countObjects(fx.dir) > looseBefore, 'the recovery commit and trees stay as unreachable objects');
  });
});

test('a git shim on PATH logs no checkout, switch, reset, restore or index write outside GIT_INDEX_FILE', async () => {
  await withDisasters(async (fx, graves) => {
    const shim = makeLoggingGit();
    const tmp = makeDir('graveyard-tmproot-');
    try {
      for (const key of [fx.reset3.tip, fx.deleted.tip, fx.ward.sha, fx.stash.sha, fx.ghost.blob]) {
        await revive(fx.dir, graves.find((g) => g.key === key).id, { now: NOW, warn: () => {}, baseEnv: shim.baseEnv, tmpdir: tmp });
      }
      const calls = shim.calls();
      assert.ok(calls.length > 20, `the shim saw ${calls.length} calls`);
      const forbidden = ['checkout', 'switch', 'reset', 'restore', 'clean', 'add', 'commit', 'merge', 'rebase', 'stash', 'apply', 'cherry-pick', 'push', 'fetch', 'gc', 'prune'];
      assert.deepEqual(calls.filter((c) => forbidden.includes(c.sub)), []);
      assert.deepEqual(calls.filter((c) => c.sub === 'config' && !c.argv.includes('--get')), []);
      const indexCommands = calls.filter((c) => ['read-tree', 'update-index', 'write-tree'].includes(c.sub));
      assert.ok(indexCommands.length >= 6);
      for (const c of indexCommands) assert.ok(c.index.startsWith(`${realpathSync(tmp)}/graveyard-revive-`) || c.index.startsWith(`${tmp}/graveyard-revive-`), c.index);
      const writers = new Set(['read-tree', 'update-index', 'write-tree', 'commit-tree', 'update-ref', 'rev-parse', 'for-each-ref', 'cat-file', 'ls-tree', 'log', 'rev-list', 'fsck', 'worktree', 'diff-tree', 'diff', 'var', 'config', 'hash-object']);
      assert.deepEqual(calls.filter((c) => c.sub === 'hash-object' && c.argv.includes('-w')), []);
      assert.deepEqual([...new Set(calls.map((c) => c.sub))].filter((s) => !writers.has(s)), []);
    } finally { removeDir(shim.dir); removeDir(tmp); }
  });
});

test('a stash revive adds exactly one commit, the new trees, and one ref', async () => {
  await withDisasters(async (fx, graves) => {
    const objects = allObjects(fx.dir);
    const refs = git(fx.dir, 'for-each-ref', '--format=%(refname)').trim().split('\n');
    const result = await reviveChecked(fx, graves.find((g) => g.key === fx.stash.sha));
    const added = [...allObjects(fx.dir)].filter(([sha]) => !objects.has(sha));
    const count = (type) => added.filter(([, t]) => t === type).length;
    assert.equal(count('commit'), 1);
    assert.deepEqual(added.filter(([, t]) => t === 'commit').map(([s]) => s), [result.target]);
    assert.equal(count('blob'), 0);
    assert.equal(count('tag'), 0);
    assert.equal(count('tree'), 1, 'the new root tree; the notes tree already exists in the stash');
    const after = git(fx.dir, 'for-each-ref', '--format=%(refname)').trim().split('\n');
    assert.deepEqual(after.filter((r) => !refs.includes(r)), [`refs/heads/${result.branch}`]);
  });
});

test('a ref revive adds no object and a ghost revive adds one commit and trees, no blob', async () => {
  await withDisasters(async (fx, graves) => {
    let objects = allObjects(fx.dir);
    for (const key of [fx.reset3.tip, fx.deleted.tip, fx.ward.sha]) {
      await reviveChecked(fx, graves.find((g) => g.key === key));
      assert.equal(allObjects(fx.dir).size, objects.size);
    }
    await reviveChecked(fx, graves.find((g) => g.key === fx.ghost.blob));
    const added = [...allObjects(fx.dir)].filter(([sha]) => !objects.has(sha));
    assert.equal(added.filter(([, t]) => t === 'commit').length, 1);
    assert.equal(added.filter(([, t]) => t === 'blob').length, 0);
    assert.ok(added.every(([, t]) => t === 'commit' || t === 'tree'));
  });
});

test('[R5.6] a reference-transaction hook that writes a marker file never runs', async () => {
  await withDisasters(async (fx, graves) => {
    const outside = makeDir('graveyard-marker-');
    const marker = join(outside, 'hook-ran');
    try {
      const hook = join(fx.dir, '.git', 'hooks', 'reference-transaction');
      writeFileSync(hook, `#!/bin/sh\ntouch '${marker}'\n`);
      chmodSync(hook, 0o755);
      const head = git(fx.dir, 'rev-parse', 'HEAD').trim();
      git(fx.dir, 'update-ref', 'refs/heads/control', head);
      assert.equal(existsSync(marker), true, 'control: plain git update-ref runs the hook');
      rmSync(marker);
      for (const key of [fx.reset3.tip, fx.deleted.tip, fx.ward.sha, fx.stash.sha, fx.ghost.blob]) {
        await revive(fx.dir, graves.find((g) => g.key === key).id, { now: NOW, warn: () => {} });
      }
      assert.equal(git(fx.dir, 'branch', '--list', 'graveyard/*').trim().split('\n').length, 5);
      assert.equal(existsSync(marker), false);
    } finally { removeDir(outside); }
  });
});

function turnSigningOn(dir, marker) {
  const gpg = join(dir, '..', `${basename(dir)}-gpg.sh`);
  writeFileSync(gpg, `#!/bin/sh\ntouch '${marker}'\nexit 1\n`);
  chmodSync(gpg, 0o755);
  git(dir, 'config', 'commit.gpgsign', 'true');
  git(dir, 'config', 'gpg.program', gpg);
  return gpg;
}

test('[R5.7] config bytes are unchanged and a gpg.program that writes a marker is never run', async () => {
  await withDisasters(async (fx, graves) => {
    const outside = makeDir('graveyard-marker-');
    const marker = join(outside, 'gpg-ran');
    const gpg = turnSigningOn(fx.dir, marker);
    try {
      const config = readFileSync(join(fx.dir, '.git', 'config'));
      for (const key of [fx.stash.sha, fx.ghost.blob, fx.reset3.tip]) {
        const result = await reviveChecked(fx, graves.find((g) => g.key === key));
        assert.equal(git(fx.dir, 'cat-file', '-p', result.target).includes('gpgsig'), false);
      }
      assert.deepEqual(readFileSync(join(fx.dir, '.git', 'config')), config);
      assert.equal(existsSync(marker), false);
    } finally { removeDir(outside); rmSync(gpg, { force: true }); }
  });
});

test('with commit.gpgsign=true the result has unsigned true', async () => {
  await withDisasters(async (fx, graves) => {
    const plain = await reviveChecked(fx, graves.find((g) => g.key === fx.stash.sha));
    assert.equal(plain.unsigned, false);
    const outside = makeDir('graveyard-marker-');
    const gpg = turnSigningOn(fx.dir, join(outside, 'gpg-ran'));
    try {
      const ghost = await reviveChecked(fx, graves.find((g) => g.key === fx.ghost.blob));
      assert.equal(ghost.unsigned, true);
      const ref = await reviveChecked(fx, graves.find((g) => g.key === fx.reset3.tip));
      assert.equal(ref.unsigned, false, 'no recovery commit was built');
    } finally { removeDir(outside); rmSync(gpg, { force: true }); }
  });
});
