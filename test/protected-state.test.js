import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { snapshotState, compareState } from './fixtures/protected-state.js';
import { git, makeRepo, removeDir } from './fixtures/repo.js';

test('compare reports one changed index byte', () => {
  const dir = makeRepo();
  try {
    const before = snapshotState(dir);
    assert.deepEqual(compareState(before, snapshotState(dir)), []);
    writeFileSync(join(dir, 'b.txt'), 'b\n');
    git(dir, 'add', 'b.txt');
    const problems = compareState(before, snapshotState(dir));
    assert.ok(problems.some((p) => p.startsWith('index')), problems.join('; '));
  } finally { removeDir(dir); }
});

test('compare reports HEAD, status and ref changes, and allows listed new refs', () => {
  const dir = makeRepo();
  try {
    const before = snapshotState(dir);
    const sha = git(dir, 'rev-parse', 'HEAD').trim();
    git(dir, 'update-ref', 'refs/heads/graveyard/x', sha);
    assert.ok(compareState(before, snapshotState(dir)).some((p) => p.startsWith('refs')));
    assert.deepEqual(compareState(before, snapshotState(dir), { newRefs: ['refs/heads/graveyard/x'] }), []);
    git(dir, 'checkout', '-q', '-b', 'other');
    const problems = compareState(before, snapshotState(dir), { newRefs: ['refs/heads/graveyard/x'] });
    assert.ok(problems.some((p) => p.startsWith('HEAD')), problems.join('; '));
    writeFileSync(join(dir, 'a.txt'), 'changed\n');
    assert.ok(compareState(before, snapshotState(dir)).some((p) => p.startsWith('status')));
  } finally { removeDir(dir); }
});

test('workTreeDigest changes when a file bytes or its mtime change, and ignores .git', async () => {
  const { workTreeDigest } = await import('./fixtures/protected-state.js');
  const { utimesSync } = await import('node:fs');
  const dir = makeRepo();
  try {
    const before = workTreeDigest(dir);
    writeFileSync(join(dir, '.git', 'noise'), 'x');
    assert.equal(workTreeDigest(dir), before);
    const t = new Date(Date.now() - 100000);
    utimesSync(join(dir, 'a.txt'), t, t);
    const touched = workTreeDigest(dir);
    assert.notEqual(touched, before);
    writeFileSync(join(dir, 'a.txt'), 'b\n');
    utimesSync(join(dir, 'a.txt'), t, t);
    assert.notEqual(workTreeDigest(dir), touched);
  } finally { removeDir(dir); }
});
