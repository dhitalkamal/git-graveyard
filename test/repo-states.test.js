import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { unbornRepo, detachedRepo, bareRepo, linkedRepo, noIdentityRepo } from './fixtures/repo-states.js';
import { git, removeDir } from './fixtures/repo.js';

const head = (dir) => git(dir, 'rev-parse', '--verify', '-q', 'HEAD', { env: {} });

test('the unborn repo has no commits and HEAD names an unborn branch', () => {
  const dir = unbornRepo();
  try {
    assert.equal(git(dir, 'symbolic-ref', 'HEAD').trim(), 'refs/heads/main');
    assert.throws(() => head(dir));
    assert.equal(git(dir, 'for-each-ref').trim(), '');
  } finally { removeDir(dir); }
});

test('the detached repo has HEAD on a commit and no symbolic ref', () => {
  const dir = detachedRepo();
  try {
    assert.throws(() => git(dir, 'symbolic-ref', '-q', 'HEAD'));
    assert.match(head(dir), /^[0-9a-f]{40}\n$/);
  } finally { removeDir(dir); }
});

test('the bare repo has no work tree', () => {
  const dir = bareRepo();
  try {
    assert.equal(git(dir, 'rev-parse', '--is-bare-repository').trim(), 'true');
  } finally { removeDir(dir); }
});

test('the linked repo has a second worktree that shares the refs', () => {
  const { root, dir, linked } = linkedRepo();
  try {
    assert.ok(existsSync(join(linked, '.git')));
    assert.equal(git(linked, 'rev-parse', '--git-common-dir').trim().endsWith('.git'), true);
    assert.equal(git(dir, 'worktree', 'list', '--porcelain').split('worktree ').length, 3);
  } finally { removeDir(root); }
});

test('the no-identity repo has commits but git var fails', () => {
  const { dir, home, baseEnv } = noIdentityRepo();
  try {
    assert.match(head(dir), /^[0-9a-f]{40}\n$/);
    assert.throws(() => execFileSync('git', ['var', 'GIT_COMMITTER_IDENT'], { cwd: dir, env: baseEnv, stdio: 'pipe' }));
  } finally { removeDir(dir); removeDir(home); }
});

test('sha256Repo reports object format sha256', async (t) => {
  const { sha256Repo } = await import('./fixtures/repo-states.js');
  const dir = sha256Repo();
  if (!dir) return t.skip('this git cannot make a sha-256 repo');
  try {
    assert.equal(git(dir, 'rev-parse', '--show-object-format').trim(), 'sha256');
    assert.equal(git(dir, 'rev-parse', 'HEAD').trim().length, 64);
  } finally { removeDir(dir); }
});
