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
