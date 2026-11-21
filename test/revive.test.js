import { test } from 'node:test';
import { chmodSync, existsSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { revive } from '../src/revive.js';
import { Pruned, ReviveError } from '../src/revive-errors.js';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { makeLoggingGit } from './fixtures/logging-git.js';
import { snapshotState, compareState } from './fixtures/protected-state.js';
import { bareRepo } from './fixtures/repo-states.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

test('a bare repo gives BareRepo with the documented message and creates nothing', async () => {
  const dir = bareRepo();
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { warn: () => {} }), (e) => e.name === 'BareRepo'
      && e.message === `bare repository: ${dir}. Run graveyard revive from a repo with a work tree.`);
    assert.equal(git(dir, 'for-each-ref').trim(), '');
  } finally { removeDir(dir); }
});

test('outside a repo the message is not a git repository: <dir>. Run graveyard from inside a repo.', async () => {
  const dir = makeDir('graveyard-plain-');
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { warn: () => {} }), (e) => e.name === 'NotARepo'
      && e.message === `not a git repository: ${dir}. Run graveyard from inside a repo.`);
  } finally { removeDir(dir); }
});

test('without git on PATH the message is git not found on PATH', async () => {
  const dir = makeDir('graveyard-plain-');
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { baseEnv: { PATH: dir }, warn: () => {} }), (e) => e.name === 'GitMissing'
      && e.message === 'git not found on PATH. Install git and try again.');
  } finally { removeDir(dir); }
});

const fake = (kind, key, headline) => ({ kind, key, id: `${kind === 'dropped-stash' ? 's' : 'c'}:${key.slice(0, 7)}`, headline, commits: [], files: [] });

test('[R7.3] an ambiguous id lists every candidate with kind and headline and creates nothing', async () => {
  const dir = makeRepo();
  try {
    const graves = [fake('lost-commits', `abcd${'1'.repeat(36)}`, 'first work'), fake('deleted-branch', `abcd${'2'.repeat(36)}`, 'branch x deleted')];
    const before = git(dir, 'for-each-ref');
    await assert.rejects(() => revive(dir, 'abcd', { scan: async () => graves }), (e) => e.name === 'UsageError'
      && e.message === 'abcd matches 2 graves:\n  c:abcd111 lost-commits first work\n  c:abcd222 deleted-branch branch x deleted\nUse more characters.');
    assert.equal(git(dir, 'for-each-ref'), before);
  } finally { removeDir(dir); }
});

test('an unknown id says no grave matches and how to list graves', async () => {
  const dir = makeRepo();
  try {
    await assert.rejects(() => revive(dir, 'c:deadbee', { scan: async () => [] }), (e) => e.name === 'UsageError'
      && e.message === 'no grave matches c:deadbee. Run graveyard scan to list graves.');
  } finally { removeDir(dir); }
});

function countObjects(dir) {
  const v = Object.fromEntries(git(dir, 'count-objects', '-v').trim().split('\n').map((l) => l.split(': ')));
  return Number(v.count) + Number(v['in-pack']);
}

const NOW = Date.UTC(2026, 10, 16, 12);

async function withDisasters(fn) {
  const fx = buildDisasters({ now: NOW });
  try {
    const graves = await scan(fx.dir, { now: NOW, remotes: true, warn: () => {} });
    await fn(fx, graves);
  } finally { removeDir(fx.dir); }
}

async function reviveChecked(fx, grave, opts = {}) {
  const before = snapshotState(fx.dir);
  const result = await revive(fx.dir, grave.id, { now: NOW, warn: () => {}, ...opts });
  const problems = compareState(before, snapshotState(fx.dir), { newRefs: [`refs/heads/${result.branch}`] });
  assert.deepEqual(problems, []);
  return result;
}

test('the 3-commit reset grave is revived on graveyard/lost-commits-<sha7> at the newest commit with no new commit', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'lost-commits' && g.key === fx.reset3.tip);
    const objectsBefore = countObjects(fx.dir);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/lost-commits-${fx.reset3.tip.slice(0, 7)}`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.reset3.tip);
    assert.equal(result.target, fx.reset3.tip);
    assert.equal(result.id, grave.id);
    assert.equal(countObjects(fx.dir), objectsBefore);
  });
});

test('the id of the force-pushed remote grave from scan --remotes can be revived', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.key === fx.remote.lost);
    assert.ok(grave, 'the remote grave is listed with remotes on');
    const plain = await scan(fx.dir, { now: NOW, warn: () => {} });
    assert.equal(plain.some((g) => g.key === fx.remote.lost), false);
    const result = await reviveChecked(fx, grave);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.remote.lost);
  });
});

test('the deleted feature branch is revived at its old tip', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'deleted-branch' && g.key === fx.deleted.tip);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/deleted-branch-${fx.deleted.tip.slice(0, 7)}`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.deleted.tip);
    assert.equal(git(fx.dir, 'rev-list', '--count', `${fx.deleted.tip}^{commit}`, '^main').trim(), '2');
  });
});

test('a ward grave is revived at the ward commit', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'ward-snapshot' && g.key === fx.ward.sha);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/ward-snapshot-${fx.ward.sha.slice(0, 7)}`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.ward.sha);
    assert.equal(git(fx.dir, 'rev-parse', `refs/graveyard/ward/${fx.ward.name}`).trim(), fx.ward.sha);
  });
});

test('a pruned target gives Pruned, exit 1 and no branch', async () => {
  const dir = makeRepo();
  try {
    const gone = 'deadbee'.padEnd(40, '1');
    const grave = { ...fake('lost-commits', gone, 'gone'), commits: [{ sha: gone }] };
    const before = git(dir, 'for-each-ref');
    await assert.rejects(() => revive(dir, grave.id, { scan: async () => [grave] }), (e) => e.name === 'Pruned'
      && e.message === `cannot revive ${grave.id}: object deadbee was pruned by git. Nothing was created.`);
    assert.equal(git(dir, 'for-each-ref'), before);
    assert.ok(new Pruned('c:x', 'abcdef0') instanceof ReviveError);
  } finally { removeDir(dir); }
});

test('the stash branch tip is the recovery commit and holds the untracked file', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'dropped-stash' && g.key === fx.stash.sha);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/dropped-stash-${fx.stash.sha.slice(0, 7)}`);
    const tip = git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim();
    assert.equal(tip, result.target);
    assert.notEqual(tip, fx.stash.sha);
    const parent = git(fx.dir, 'rev-parse', `${fx.stash.sha}^1`).trim();
    const changes = git(fx.dir, 'diff-tree', '-r', '--name-status', parent, tip).trim().split('\n').sort();
    assert.deepEqual(changes, ['A\tnotes/refund-ideas.md', 'M\tsrc/cart.js']);
    assert.match(git(fx.dir, 'log', '-1', '--format=%B', tip), new RegExp(`Graveyard-Revived: ${fx.stash.sha}`));
  });
});

test('the ghost branch holds recovered/<sha7>/<guessed path>, and blob.txt when there is no guess', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'ghost-file' && g.key === fx.ghost.blob);
    const result = await reviveChecked(fx, grave);
    const sha7 = fx.ghost.blob.slice(0, 7);
    const path = grave.guess ? `recovered/${sha7}/${grave.guess.path}` : `recovered/${sha7}/blob.txt`;
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}:${path}`).trim(), fx.ghost.blob);
    assert.equal(result.path, path);
    assert.equal(existsSync(join(fx.dir, 'recovered')), false);
    const head = git(fx.dir, 'rev-parse', 'HEAD').trim();
    assert.equal(git(fx.dir, 'diff-tree', '-r', '--name-status', head, result.target).trim(), `A\t${path}`);
  });
  const dir = makeRepo();
  try {
    const blob = git(dir, 'hash-object', '-w', '--stdin', { input: 'orphan\n' }).trim();
    const grave = { ...fake('ghost-file', blob, 'Staged file, owner unknown'), id: `g:${blob.slice(0, 7)}`, guess: null };
    const result = await revive(dir, grave.id, { scan: async () => [grave] });
    assert.equal(result.path, `recovered/${blob.slice(0, 7)}/blob.txt`);
    assert.equal(git(dir, 'show', `${result.branch}:recovered/${blob.slice(0, 7)}/blob.txt`), 'orphan\n');
  } finally { removeDir(dir); }
});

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

function allObjects(dir) {
  const out = git(dir, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname) %(objecttype)').trim().split('\n');
  return new Map(out.map((l) => l.split(' ')));
}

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
