import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { judge } from '../src/ward-judge.js';
import { linkedRepo } from './fixtures/repo-states.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

async function inRepo(fn) {
  const w = makeWardEnv();
  const dir = makeRepo();
  try {
    await fn({ dir, env: w.env, j: (line, cwd = dir) => judge(line, cwd, { env: w.env }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

test('cd app && git -C sub reset --hard targets <cwd>/app/sub; two destructive calls in one work tree give one target with the first call text', () => inRepo(async ({ dir, env, j }) => {
  const sub = join(dir, 'app', 'sub');
  mkdirSync(sub, { recursive: true });
  git(sub, 'init', '-q', '-b', 'main', { env });
  const one = await j('cd app && git -C sub reset --hard');
  assert.equal(one.length, 1);
  assert.equal(one[0].dir, sub);
  const two = await j('git reset --hard HEAD~1 && git clean -fd');
  assert.equal(two.length, 1);
  assert.equal(two[0].text, 'git reset --hard HEAD~1');
}));

test('git --git-dir=x/.git --work-tree=x reset --hard gives a target whose env holds GIT_DIR and GIT_WORK_TREE, resolved against the directory', () => inRepo(async ({ dir, j }) => {
  const x = makeRepo();
  try {
    const [t] = await j(`git --git-dir=${x}/.git --work-tree=${x} reset --hard`);
    assert.equal(t.env.GIT_DIR, join(x, '.git'));
    assert.equal(t.env.GIT_WORK_TREE, x);
    const [r] = await j('git --git-dir=.git --work-tree=. reset --hard');
    assert.equal(r.env.GIT_DIR, join(dir, '.git'));
    assert.equal(r.env.GIT_WORK_TREE, dir);
  } finally { removeDir(x); }
}));

test('git checkout src/app.js gives a target and git checkout main gives none; a remote-only branch name and an old git that fails rev-parse give a target', () => inRepo(async ({ dir, env, j }) => {
  assert.equal((await j('git checkout src/app.js')).length, 1);
  assert.equal((await j('git checkout main')).length, 0);
  assert.equal((await j('git checkout feature')).length, 1);
  const bin = makeDir('graveyard-oldgit-');
  try {
    const fake = join(bin, 'git');
    const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    writeFileSync(fake, `#!/bin/sh\nfor a in "$@"; do [ "$a" = --verify ] && exit 1; done\nexec ${realGit} "$@"\n`);
    chmodSync(fake, 0o755);
    const old = { ...env, PATH: `${bin}:${env.PATH}` };
    assert.equal((await judge('git checkout main', dir, { env: old })).length, 1);
  } finally { removeDir(bin); }
}));

test('worktree remove --force <linked> targets the linked worktree; a path that is not a worktree targets the current one', async () => {
  const w = makeWardEnv();
  const { root, dir, linked } = linkedRepo();
  try {
    const [t] = await judge(`git worktree remove --force ${linked}`, dir, { env: w.env });
    assert.equal(realpathSync(t.dir), realpathSync(linked));
    const [u] = await judge(`git worktree remove --force ${join(root, 'nope')}`, dir, { env: w.env });
    assert.equal(u.dir, dir);
    const [v] = await judge('git worktree remove --force ../linked', dir, { env: w.env });
    assert.equal(realpathSync(v.dir), realpathSync(linked));
  } finally { removeDir(root); w.cleanup(); }
});

test('a destructive call in a directory that is not a repo and a cd into a missing directory give no target and no error', async () => {
  const plain = makeDir('graveyard-plain-');
  const w = makeWardEnv({ GIT_CEILING_DIRECTORIES: dirname(plain) });
  try {
    assert.deepEqual(await judge('git reset --hard', plain, { env: w.env }), []);
    assert.deepEqual(await judge('cd missing && git reset --hard', plain, { env: w.env }), []);
    assert.deepEqual(await judge('git -C missing worktree remove -f x', plain, { env: w.env }), []);
  } finally { removeDir(plain); w.cleanup(); }
});
