import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revive } from '../src/revive.js';
import { bareRepo } from './fixtures/repo-states.js';
import { git, makeDir, removeDir } from './fixtures/repo.js';

test('a bare repo gives BareRepo with the documented message and creates nothing', async () => {
  const dir = bareRepo();
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { warn: () => {} }), (e) => e.name === 'BareRepo'
      && e.message === `bare repository: ${dir}. Run graveyard revive from a repo with a work tree.`);
    assert.equal(git(dir, 'for-each-ref').trim(), '');
  } finally { removeDir(dir); }
});

test('outside a repo the message is not a git repository: <dir>. Run graveyard from inside a repo.', async () => {
  const dir = makeDir('graveyard-plain-');
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { warn: () => {} }), (e) => e.name === 'NotARepo'
      && e.message === `not a git repository: ${dir}. Run graveyard from inside a repo.`);
  } finally { removeDir(dir); }
});

test('without git on PATH the message is git not found on PATH', async () => {
  const dir = makeDir('graveyard-plain-');
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { baseEnv: { PATH: dir }, warn: () => {} }), (e) => e.name === 'GitMissing'
      && e.message === 'git not found on PATH. Install git and try again.');
  } finally { removeDir(dir); }
});
