import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { guard } from '../src/ward-guard.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { git, makeRepo, removeDir } from './fixtures/repo.js';

async function inRepo(fn, extra = {}) {
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000', ...extra });
  const dir = makeRepo();
  try {
    const lines = [];
    const run = (line, opts = {}) => guard(line, dir, { env: w.env, warn: (l) => lines.push(l), ...opts });
    await fn({ dir, env: w.env, lines, run, g: (...a) => git(dir, ...a, { env: w.env }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

test("a destructive call makes a ward and prints 'graveyard: saved w:<id> before <text>. Raise it with: graveyard revive w:<id>' once; nothing to save and already saved print nothing", () => inRepo(async ({ dir, lines, run }) => {
  await run('git reset --hard');
  assert.deepEqual(lines, [], 'clean tree: nothing to save');
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  const r = await run('git reset --hard HEAD~1 && git clean -fd');
  assert.equal(r.saved.length, 1);
  const id = r.saved[0].id;
  assert.deepEqual(lines, [`graveyard: saved w:${id} before git reset --hard HEAD~1. Raise it with: graveyard revive w:${id}`]);
  await run('git reset --hard');
  assert.equal(lines.length, 1, 'already saved: no second line');
  await run('git status');
  assert.equal(lines.length, 1);
}));

test("a failing snapshot prints 'graveyard: ward failed: <what happened>. The command runs anyway.' and the guard returns", () => inRepo(async ({ dir, env, lines, run }) => {
  const boom = async () => { throw new Error(`cannot lock ref.${'x'.repeat(300)}\nsecond line`); };
  const r = await run('git reset --hard', { snapshot: boom });
  assert.deepEqual(r, { saved: [] });
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^graveyard: ward failed: cannot lock ref\.x+\. The command runs anyway\.$/);
  assert.ok(lines[0].length < 260);
  lines.length = 0;
  await run('git reset --hard', { env: { ...env, GRAVEYARD_REAL_GIT: '/nonexistent/git' } });
  assert.deepEqual(lines, ['graveyard: ward failed: git not found on PATH. Install git and try again. The command runs anyway.']);
}));
