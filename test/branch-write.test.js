import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBranch } from '../src/branch-write.js';
import { openWriter } from '../src/gitw.js';
import { openRepo } from '../src/repo.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

async function setup() {
  const dir = makeRepo();
  const tempDir = makeDir('graveyard-temp-');
  const repo = await openRepo(dir);
  const head = git(dir, 'rev-parse', 'HEAD').trim();
  return { dir, repo, head, w: openWriter({ repo, tempDir }), done: () => { removeDir(dir); removeDir(tempDir); } };
}

const BASE = 'graveyard/lost-commits-1a2b3c4';

test('creates refs/heads/graveyard/lost-commits-1a2b3c4 at the target with the reflog message', async () => {
  const s = await setup();
  try {
    const name = await createBranch({ repo: s.repo, w: s.w, base: BASE, target: s.head, id: 'c:1a2b3c4' });
    assert.equal(name, BASE);
    assert.equal(git(s.dir, 'rev-parse', `refs/heads/${BASE}`).trim(), s.head);
    assert.equal(git(s.dir, 'reflog', 'show', '--format=%gs', `refs/heads/${BASE}`).trim(), 'graveyard: revive c:1a2b3c4');
  } finally { s.done(); }
});

test('a taken name gives -2, then -3', async () => {
  const s = await setup();
  try {
    const args = { repo: s.repo, w: s.w, base: BASE, target: s.head, id: 'c:1a2b3c4' };
    assert.equal(await createBranch(args), BASE);
    assert.equal(await createBranch(args), `${BASE}-2`);
    assert.equal(await createBranch(args), `${BASE}-3`);
    assert.equal(git(s.dir, 'branch', '--list', 'graveyard/*').split('\n').filter(Boolean).length, 3);
  } finally { s.done(); }
});
