import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesLong } from '../src/git-options.js';

test('--har and --h match the hard option of reset', () => {
  for (const t of ['--hard', '--har', '--h', '--hard=1']) assert.equal(matchesLong(t, 'hard'), true, t);
  for (const t of ['--', '-h', '--hardx', '--soft', '--no-hard', 'hard']) assert.equal(matchesLong(t, 'hard'), false, t);
});

test('a prefix of an override option that two options share does not match', async () => {
  const { matchesOverride } = await import('../src/git-options.js');
  assert.equal(matchesOverride('restore', '--staged', 'staged'), true);
  assert.equal(matchesOverride('restore', '--st', 'staged'), true);
  assert.equal(matchesOverride('restore', '--s', 'staged'), false);
  assert.equal(matchesOverride('restore', '--stagedx', 'staged'), false);
  assert.equal(matchesOverride('clean', '--dry-run', 'dry-run'), true);
  assert.equal(matchesOverride('clean', '--d', 'dry-run'), true);
  assert.equal(matchesOverride('rm', '--c', 'cached'), true);
  assert.equal(matchesOverride('rm', '--cached=1', 'cached'), true);
  assert.equal(matchesOverride('rm', '--d', 'cached'), false);
});

test('-xdf holds f, -efoo stops at the value letter e, -fc holds f before the value letter c, -D is not -d', async () => {
  const { scanCluster } = await import('../src/git-options.js');
  assert.deepEqual([...scanCluster('clean', '-xdf')].sort(), ['d', 'f', 'x']);
  assert.deepEqual([...scanCluster('clean', '-efoo')], ['e']);
  assert.deepEqual([...scanCluster('switch', '-fc')].sort(), ['c', 'f']);
  assert.deepEqual([...scanCluster('switch', '-cf')], ['c']);
  assert.ok(scanCluster('branch', '-D').has('D') && !scanCluster('branch', '-D').has('d'));
  assert.deepEqual([...scanCluster('clean', '--force')], []);
  assert.deepEqual([...scanCluster('clean', '-')], []);
});
