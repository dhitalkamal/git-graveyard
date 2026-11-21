import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { ghostCommit } from '../src/recovery.js';
import { planRevive } from '../src/revive-plan.js';
import { openWriter } from '../src/gitw.js';
import { openRepo } from '../src/repo.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

async function setup(dir = makeRepo()) {
  const tempDir = makeDir('graveyard-temp-');
  const repo = await openRepo(dir);
  return { dir, repo, tempDir, w: openWriter({ repo, tempDir }), done: () => { removeDir(dir); removeDir(tempDir); } };
}

function ghostGrave(dir, text, path = 'src/new.js') {
  const blob = git(dir, 'hash-object', '-w', '--stdin', { input: text }).trim();
  return { kind: 'ghost-file', id: `g:${blob.slice(0, 7)}`, key: blob, headline: 'Staged version', guess: path ? { path, score: 90 } : null };
}

test('the ghost commit tree is the HEAD tree plus recovered/<sha7>/<path>', async () => {
  const s = await setup();
  try {
    const grave = ghostGrave(s.dir, 'old version\n');
    const head = git(s.dir, 'rev-parse', 'HEAD').trim();
    const { commit } = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.equal(git(s.dir, 'rev-parse', `${commit}^`).trim(), head);
    const changes = git(s.dir, 'diff-tree', '-r', '--name-status', head, commit).trim();
    assert.equal(changes, `A\trecovered/${grave.key.slice(0, 7)}/src/new.js`);
    assert.equal(git(s.dir, 'show', `${commit}:recovered/${grave.key.slice(0, 7)}/src/new.js`), 'old version\n');
    assert.match(git(s.dir, 'log', '-1', '--format=%B', commit), /Graveyard-Revived: [0-9a-f]{40}/);
  } finally { s.done(); }
});

test('[R3.9] the recovered file is not written to the work tree', async () => {
  const s = await setup();
  try {
    const grave = ghostGrave(s.dir, 'old version\n');
    const before = git(s.dir, 'status', '--porcelain', '--ignored');
    const { commit } = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.ok(commit);
    assert.equal(existsSync(join(s.dir, 'recovered')), false);
    assert.equal(git(s.dir, 'status', '--porcelain', '--ignored'), before);
    assert.equal(git(s.dir, 'rev-parse', 'HEAD').trim(), git(s.dir, 'rev-parse', `${commit}^`).trim());
  } finally { s.done(); }
});
