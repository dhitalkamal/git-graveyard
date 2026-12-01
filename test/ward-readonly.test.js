import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { scan } from '../src/scan.js';
import { showGrave } from '../src/show.js';
import { snapshot } from '../src/ward-snapshot.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { compareState, snapshotState, workTreeDigest } from './fixtures/protected-state.js';
import { makeRepo, removeDir } from './fixtures/repo.js';

// ward list joins this test when it is built
test('scan and show leave the protected state unchanged with a ward present', async () => {
  const w = makeWardEnv({ GRAVEYARD_NOW: String(Math.floor(Date.now() / 1000) - 3600) });
  const dir = makeRepo();
  try {
    writeFileSync(join(dir, 'a.txt'), 'edited\n');
    writeFileSync(join(dir, 'new.txt'), 'new\n');
    const made = await snapshot({ dir, guarded: 'git reset --hard', env: w.env });
    assert.equal(made.made, true);
    const before = snapshotState(dir);
    const treeBefore = workTreeDigest(dir);
    const graves = await scan(dir);
    assert.ok(graves.some((g) => g.id === `w:${made.id}`), 'the ward is listed');
    await showGrave(dir, `w:${made.id}`);
    assert.deepEqual(compareState(before, snapshotState(dir)), []);
    assert.equal(workTreeDigest(dir), treeBefore);
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
});
