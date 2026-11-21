import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revive } from '../src/revive.js';
import { bareRepo } from './fixtures/repo-states.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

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

const fake = (kind, key, headline) => ({ kind, key, id: `${kind === 'dropped-stash' ? 's' : 'c'}:${key.slice(0, 7)}`, headline, commits: [], files: [] });

test('[R7.3] an ambiguous id lists every candidate with kind and headline and creates nothing', async () => {
  const dir = makeRepo();
  try {
    const graves = [fake('lost-commits', `abcd${'1'.repeat(36)}`, 'first work'), fake('deleted-branch', `abcd${'2'.repeat(36)}`, 'branch x deleted')];
    const before = git(dir, 'for-each-ref');
    await assert.rejects(() => revive(dir, 'abcd', { scan: async () => graves }), (e) => e.name === 'UsageError'
      && e.message === 'abcd matches 2 graves:\n  c:abcd111 lost-commits first work\n  c:abcd222 deleted-branch branch x deleted\nUse more characters.');
    assert.equal(git(dir, 'for-each-ref'), before);
  } finally { removeDir(dir); }
});

test('an unknown id says no grave matches and how to list graves', async () => {
  const dir = makeRepo();
  try {
    await assert.rejects(() => revive(dir, 'c:deadbee', { scan: async () => [] }), (e) => e.name === 'UsageError'
      && e.message === 'no grave matches c:deadbee. Run graveyard scan to list graves.');
  } finally { removeDir(dir); }
});
