import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { judge } from '../src/ward-judge.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { git, makeRepo, removeDir } from './fixtures/repo.js';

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
