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
