import { test } from 'node:test';
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '../src/repo.js';
import { NotARepo } from '../src/git.js';
import { makeDir, makeRepo, removeDir, git } from './fixtures/repo.js';

const real = (p) => realpathSync(p);

test('returns the common objects dir from a linked worktree', async () => {
  const repo = makeRepo();
  try {
    const wt = join(repo, 'wt');
    git(repo, 'worktree', 'add', '-q', '--detach', wt);
    const r = await openRepo(wt);
    assert.equal(real(r.top), real(wt));
    assert.equal(real(r.objectsDir), real(join(repo, '.git', 'objects')));
    assert.equal(real(r.commonDir), real(join(repo, '.git')));
    assert.notEqual(real(r.gitDir), real(r.commonDir));
    assert.equal(r.format, 'sha1');
  } finally {
    removeDir(repo);
  }
});

test('from a subdirectory it finds the top', async () => {
  const repo = makeRepo();
  try {
    git(repo, 'config', 'core.quotePath', 'true');
    const r = await openRepo(join(repo, '.git', '..'));
    assert.equal(real(r.top), real(repo));
  } finally {
    removeDir(repo);
  }
});

test('outside a repo it throws NotARepo with the directory', async () => {
  const dir = makeDir();
  try {
    await assert.rejects(openRepo(dir, { baseEnv: { ...process.env, GIT_CEILING_DIRECTORIES: dir } }),
      (e) => e instanceof NotARepo && e.dir === dir);
  } finally {
    removeDir(dir);
  }
});
