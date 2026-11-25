import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, rmSync, chmodSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { snapshot } from '../src/ward-snapshot.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { git, makeRepo, removeDir } from './fixtures/repo.js';

// a repo with one tracked file a.txt and a temp HOME; fn gets { dir, env, snap }
async function inRepo(fn, { repo = makeRepo, extra = {} } = {}) {
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000', ...extra });
  const dir = repo();
  try {
    const snap = (opts = {}) => snapshot({ dir, env: w.env, guarded: 'git reset --hard', ...opts });
    await fn({ dir, env: w.env, snap, g: (...a) => git(dir, ...a, { env: w.env }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

const tree = (g, sha) => g('ls-tree', '-r', '--name-only', '-z', sha).split('\0').filter(Boolean).sort();

test('the ward tree holds an edited tracked file and an untracked file as they are on disk', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  writeFileSync(join(dir, 'new.txt'), 'brand new\n');
  const r = await snap();
  assert.equal(r.made, true);
  assert.deepEqual(tree(g, r.sha), ['a.txt', 'new.txt']);
  assert.equal(g('show', `${r.sha}:a.txt`), 'edited\n');
  assert.equal(g('show', `${r.sha}:new.txt`), 'brand new\n');
  assert.equal(g('rev-parse', `refs/graveyard/ward/${r.id}`).trim(), r.sha);
}));
