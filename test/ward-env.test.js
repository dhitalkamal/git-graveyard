import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, devNull } from 'node:os';
import { makeWardEnv } from './fixtures/ward-env.js';

test('makeWardEnv gives a temp HOME, a separate GRAVEYARD_HOME and GIT_CONFIG_GLOBAL at the null device', () => {
  const w = makeWardEnv();
  try {
    assert.ok(w.home.startsWith(tmpdir()) || w.home.includes('graveyard-'));
    assert.equal(w.env.HOME, w.home);
    assert.ok(w.env.GRAVEYARD_HOME && w.env.GRAVEYARD_HOME !== w.home);
    assert.equal(w.env.GIT_CONFIG_GLOBAL, devNull);
    assert.equal(w.env.GIT_CONFIG_SYSTEM, devNull);
    assert.ok(!Object.keys(w.env).some((k) => k === 'GIT_DIR' || k === 'GIT_INDEX_FILE'));
    w.assertHomeEmpty();
  } finally { w.cleanup(); }
});

test('assertHomeEmpty throws when a file appears in HOME, and cleanup removes the folders', () => {
  const w = makeWardEnv();
  writeFileSync(join(w.home, 'stray'), 'x');
  assert.throws(() => w.assertHomeEmpty(), /HOME is not empty/);
  w.cleanup();
  assert.equal(existsSync(w.home), false);
});
