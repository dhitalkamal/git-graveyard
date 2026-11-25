import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openWardWriter } from '../src/ward-write.js';
import { makeArgvProgram } from './fixtures/ward-fakes.js';
import { makeDir, removeDir } from './fixtures/repo.js';

const SHA = 'a'.repeat(40);
const ZERO = '0'.repeat(40);

function setup(extra = {}) {
  const fake = makeArgvProgram('realgit');
  const tempDir = makeDir('graveyard-wtemp-');
  const repo = { dir: tempDir, top: tempDir, format: 'sha1' };
  const env = { ...process.env, ...fake.env, GRAVEYARD_REAL_GIT: fake.path, ...extra };
  const w = openWardWriter({ repo, tempDir, env });
  return { fake, tempDir, w, indexFile: join(tempDir, 'index'), done: () => { removeDir(fake.dir); removeDir(tempDir); } };
}

test('[R13.3] refuses git checkout before it starts git, and every other form outside the allowlist', async () => {
  const { fake, w, indexFile, done } = setup();
  try {
    const bad = [['checkout', 'main'], ['reset', '--hard'], ['read-tree', '--reset', SHA], ['read-tree'], ['add', '-A'], ['add', '.'],
      ['add', '-A', '--ignore-errors', 'file'], ['write-tree', '--missing-ok'], ['commit-tree', SHA, '-m', 'x'], ['commit-tree', 'HEAD'],
      ['update-ref', 'refs/heads/main', SHA, ZERO], ['stash', 'drop'], ['clean', '-fd'], ['config', 'a', 'b']];
    for (const args of bad) await assert.rejects(() => w.run(args, { indexFile }), { name: 'GitRefused' }, args.join(' '));
    assert.deepEqual(fake.calls(), []);
    await w.run(['read-tree', SHA], { indexFile });
    await w.run(['add', '-A', '--ignore-errors'], { indexFile });
    await w.run(['write-tree'], { indexFile });
    await w.run(['commit-tree', SHA], {});
    await w.run(['commit-tree', SHA, '-p', SHA], {});
    assert.equal(fake.calls().length, 5);
  } finally { done(); }
});
