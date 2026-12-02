import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { revive } from '../src/revive.js';
import { scan } from '../src/scan.js';
import { detachedRepo, linkedRepo, noIdentityRepo, plainGit } from './fixtures/repo-states.js';
import { snapshotState, compareState } from './fixtures/protected-state.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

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

// four disasters, then HEAD is moved onto an unborn orphan branch
function limboRepo() {
  const dir = makeRepo();
  git(dir, 'switch', '-q', '-c', 'feature');
  writeFileSync(join(dir, 'f.txt'), 'feature work\n');
  git(dir, 'add', 'f.txt');
  git(dir, 'commit', '-q', '-m', 'feature work');
  const feature = git(dir, 'rev-parse', 'HEAD').trim();
  git(dir, 'switch', '-q', 'main');
  for (const n of ['b', 'c']) {
    writeFileSync(join(dir, `${n}.txt`), `${n}\n`);
    git(dir, 'add', `${n}.txt`);
    git(dir, 'commit', '-q', '-m', `add ${n}`);
  }
  const lost = git(dir, 'rev-parse', 'HEAD').trim();
  git(dir, 'reset', '-q', '--hard', 'HEAD~2');
  writeFileSync(join(dir, 'a.txt'), 'a changed\n');
  writeFileSync(join(dir, 'u.txt'), 'untracked\n');
  git(dir, 'stash', 'push', '-q', '-u');
  const stash = git(dir, 'rev-parse', 'stash@{0}').trim();
  git(dir, 'stash', 'drop', '-q');
  const tree = git(dir, 'rev-parse', 'HEAD^{tree}').trim();
  const ward = git(dir, 'commit-tree', tree, '-p', 'HEAD', '-m', 'ward: git reset --hard\n\non branch main').trim();
  git(dir, 'update-ref', 'refs/graveyard/ward/1', ward);
  git(dir, 'branch', '-q', '-D', 'feature');
  git(dir, 'checkout', '-q', '--orphan', 'limbo');
  git(dir, 'rm', '-rfq', '.');
  return { dir, feature, lost, stash, ward };
}

test('lost commits, deleted branch, stash and ward are revived in a repo whose HEAD is unborn', async () => {
  const fx = limboRepo();
  try {
    assert.throws(() => git(fx.dir, 'rev-parse', '--verify', '-q', 'HEAD'));
    const graves = await scan(fx.dir, { warn: () => {} });
    const before = snapshotState(fx.dir);
    // git cannot read the HEAD reflog while HEAD is unborn, so the deleted branch is listed as lost commits
    for (const [key, kind] of [[fx.lost, 'lost-commits'], [fx.feature, 'lost-commits'], [fx.stash, 'dropped-stash'], [fx.ward, 'ward-snapshot']]) {
      const grave = graves.find((g) => g.key === key);
      assert.ok(grave, `scan lists the ${kind} grave`);
      const result = await revive(fx.dir, grave.id, { warn: () => {} });
      assert.equal(result.kind, kind);
      assert.equal(git(fx.dir, 'rev-parse', '--verify', `refs/heads/${result.branch}`).trim(), result.target);
    }
    const problems = compareState(before, snapshotState(fx.dir), { newRefs: git(fx.dir, 'for-each-ref', '--format=%(refname)', 'refs/heads/graveyard/').trim().split('\n') });
    assert.deepEqual(problems, []);
    assert.equal(git(fx.dir, 'symbolic-ref', 'HEAD').trim(), 'refs/heads/limbo');
  } finally { removeDir(fx.dir); }
});

test('the branch lands in the shared refs and both worktrees keep HEAD, index and status', async () => {
  const { root, dir, linked } = linkedRepo();
  try {
    git(linked, 'commit', '-q', '--allow-empty', '-m', 'linked moves on');
    writeFileSync(join(linked, 'dirty.txt'), 'dirty\n');
    git(linked, 'add', 'dirty.txt');
    writeFileSync(join(dir, 'main-dirty.txt'), 'dirty too\n');
    const ghost = ghostIn(dir);
    const old = git(dir, 'rev-parse', 'HEAD').trim();
    const lost = { kind: 'lost-commits', key: old, id: `c:${old.slice(0, 7)}`, headline: 'x', commits: [{ sha: old }], files: [] };
    const beforeMain = snapshotState(dir);
    const beforeLinked = snapshotState(linked);
    const linkedHead = git(linked, 'rev-parse', 'HEAD').trim();
    const result = await revive(linked, ghost.id, { scan: async () => [ghost, lost] });
    const second = await revive(linked, lost.id, { scan: async () => [ghost, lost] });
    const newRefs = [`refs/heads/${result.branch}`, `refs/heads/${second.branch}`];
    assert.deepEqual(compareState(beforeMain, snapshotState(dir), { newRefs }), []);
    assert.deepEqual(compareState(beforeLinked, snapshotState(linked), { newRefs }), []);
    assert.equal(git(dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), result.target);
    assert.notEqual(linkedHead, git(dir, 'rev-parse', 'HEAD').trim());
    assert.equal(git(dir, 'rev-parse', `${result.target}^`).trim(), linkedHead, 'the ghost sits on the HEAD of the worktree revive ran in');
  } finally { removeDir(root); }
});

test('a stash revive in a repo with no identity is authored by Graveyard <graveyard@localhost>', async () => {
  const { dir, home, baseEnv } = noIdentityRepo();
  try {
    writeFileSync(join(dir, 'a.txt'), 'changed\n');
    git(dir, 'stash', 'push', '-q');
    const key = git(dir, 'rev-parse', 'stash@{0}').trim();
    git(dir, 'stash', 'drop', '-q');
    assert.throws(() => plainGit(dir, baseEnv, 'var', 'GIT_COMMITTER_IDENT'));
    const config = readFileSync(join(dir, '.git', 'config'));
    const grave = { kind: 'dropped-stash', key, id: `s:${key.slice(0, 7)}`, headline: 'WIP', commits: [], files: [] };
    const result = await revive(dir, grave.id, { baseEnv, scan: async () => [grave] });
    const body = plainGit(dir, baseEnv, 'cat-file', '-p', result.target);
    assert.match(body, /^author Graveyard <graveyard@localhost> /m);
    assert.match(body, /^committer Graveyard <graveyard@localhost> /m);
    assert.deepEqual(readFileSync(join(dir, '.git', 'config')), config);
  } finally { removeDir(dir); removeDir(home); }
});

function sha256Repo() {
  const dir = makeDir('graveyard-sha256-');
  try {
    git(dir, 'init', '-q', '-b', 'main', '--object-format=sha256');
  } catch {
    removeDir(dir);
    return null;
  }
  writeFileSync(join(dir, 'a.txt'), 'a\n');
  git(dir, 'add', 'a.txt');
  git(dir, 'commit', '-q', '-m', 'first');
  return dir;
}

test('a sha-256 repo gets a 64 character zero old id and a working branch', async (t) => {
  const dir = sha256Repo();
  if (!dir) {
    t.skip('this git cannot make sha-256 repos');
    return;
  }
  try {
    const ghost = ghostIn(dir);
    const head = git(dir, 'rev-parse', 'HEAD').trim();
    const lost = { kind: 'lost-commits', key: head, id: `c:${head.slice(0, 7)}`, headline: 'x', commits: [{ sha: head }], files: [] };
    assert.equal(head.length, 64);
    for (const grave of [ghost, lost]) {
      const result = await revive(dir, grave.id, { scan: async () => [ghost, lost] });
      assert.equal(git(dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), result.target);
      assert.equal(result.target.length, 64);
    }
    assert.equal(git(dir, 'rev-parse', '--show-object-format').trim(), 'sha256');
  } finally { removeDir(dir); }
});

test('a ghost whose guessed path has a space, a newline and a leading dash is recovered under that exact name', async () => {
  const dir = makeRepo();
  try {
    const odd = '-dir with space/line\nbreak -x.txt';
    const ghost = ghostIn(dir, 'odd\n', odd);
    const result = await revive(dir, ghost.id, { scan: async () => [ghost] });
    const want = `recovered/${ghost.key.slice(0, 7)}/${odd}`;
    assert.equal(result.path, want);
    const listed = git(dir, 'ls-tree', '-r', '-z', '--name-only', result.target).split('\0').filter(Boolean);
    assert.ok(listed.includes(want), JSON.stringify(listed));
    assert.equal(git(dir, 'rev-parse', `${result.target}:${want}`).trim(), ghost.key);
    assert.equal(readdirSync(dir).includes('recovered'), false);
  } finally { removeDir(dir); }
});
