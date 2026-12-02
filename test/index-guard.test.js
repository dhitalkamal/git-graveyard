import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkIndex, IndexGuard } from '../src/index-guard.js';
import { makeDir, removeDir } from './fixtures/repo.js';

test('refuses when GIT_INDEX_FILE is unset', () => {
  const temp = makeDir('graveyard-guard-');
  try {
    assert.throws(() => checkIndex(undefined, temp), IndexGuard);
    assert.throws(() => checkIndex('', temp), IndexGuard);
  } finally { removeDir(temp); }
});

test('refuses a path outside the temp directory, a relative path, a .. path and symlinks', () => {
  const temp = makeDir('graveyard-guard-');
  const other = makeDir('graveyard-other-');
  const target = makeDir('graveyard-target-');
  try {
    mkdirSync(join(temp, 'sub'));
    symlinkSync(target, join(temp, 'linkdir'));
    writeFileSync(join(target, 'real'), '');
    symlinkSync(join(target, 'real'), join(temp, 'linkfile'));
    const bad = {
      'a path in the repo': join(temp, '..', 'repo-like', 'index'),
      'outside the temp directory': join(other, 'index'),
      'a .. path': join(temp, 'sub', '..', '..', 'x', 'index'),
      'a relative path': 'index',
      'a symlinked directory': join(temp, 'linkdir', 'index'),
      'a symlinked file': join(temp, 'linkfile'),
    };
    for (const [name, file] of Object.entries(bad)) assert.throws(() => checkIndex(file, temp), IndexGuard, name);
    assert.doesNotThrow(() => checkIndex(join(temp, 'index'), temp));
  } finally { removeDir(temp); removeDir(other); removeDir(target); }
});
