import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesLong } from '../src/git-options.js';

test('--har and --h match the hard option of reset', () => {
  for (const t of ['--hard', '--har', '--h', '--hard=1']) assert.equal(matchesLong(t, 'hard'), true, t);
  for (const t of ['--', '-h', '--hardx', '--soft', '--no-hard', 'hard']) assert.equal(matchesLong(t, 'hard'), false, t);
});
