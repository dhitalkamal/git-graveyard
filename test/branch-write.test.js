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

test('[R4.4] a ref created after the first try makes it use -2 and keeps the other branch', async () => {
  const s = await setup();
  try {
    git(s.dir, 'commit', '-q', '--allow-empty', '-m', 'second');
    const other = git(s.dir, 'rev-parse', 'HEAD').trim();
    let first = true;
    const racing = {
      async run(args) {
        if (first) {
          first = false;
          git(s.dir, 'update-ref', `refs/heads/${BASE}`, other);
        }
        return s.w.run(args);
      },
    };
    const name = await createBranch({ repo: s.repo, w: racing, base: BASE, target: s.head, id: 'c:1a2b3c4' });
    assert.equal(name, `${BASE}-2`);
    assert.equal(git(s.dir, 'rev-parse', `refs/heads/${BASE}`).trim(), other);
    assert.equal(git(s.dir, 'rev-parse', `refs/heads/${BASE}-2`).trim(), s.head);
  } finally { s.done(); }
});

test('[R4.5] a branch called graveyard blocks the name and the error names it', async () => {
  const s = await setup();
  try {
    git(s.dir, 'branch', 'graveyard');
    const before = git(s.dir, 'for-each-ref', '--format=%(refname)');
    await assert.rejects(
      () => createBranch({ repo: s.repo, w: s.w, base: BASE, target: s.head, id: 'c:1a2b3c4' }),
      (e) => e.name === 'BranchBlocked' && e.message.includes('refs/heads/graveyard is in the way') && e.message.includes('Rename or delete'),
    );
    assert.equal(git(s.dir, 'for-each-ref', '--format=%(refname)'), before);
  } finally { s.done(); }
});

test('a branch below the new name blocks it and the error names the new name', async () => {
  const s = await setup();
  try {
    git(s.dir, 'branch', `${BASE}/sub`);
    await assert.rejects(
      () => createBranch({ repo: s.repo, w: s.w, base: BASE, target: s.head, id: 'c:1a2b3c4' }),
      (e) => e.name === 'BranchBlocked' && e.message.includes(`refs/heads/${BASE}`),
    );
  } finally { s.done(); }
});

test('gives NoFreeName when 1000 candidates are taken', async () => {
  const tried = [];
  const w = { async run(args) { tried.push(args[3]); throw Object.assign(new Error('exists'), { name: 'GitFailed' }); } };
  await assert.rejects(
    () => createBranch({ repo: { format: 'sha1', dir: '/' }, w, base: BASE, target: 'a'.repeat(40), id: 'c:1', exists: async () => true }),
    (e) => e.name === 'NoFreeName' && e.message.includes('Delete old graveyard/ branches'),
  );
  assert.equal(tried.length, 1000);
  assert.equal(tried.at(-1), `refs/heads/${BASE}-1000`);
});
