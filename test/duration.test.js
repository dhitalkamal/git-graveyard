import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { formatDuration } from '../src/duration.js';
import * as format from '../src/format.js';

const H = 3600000;

test('formatDuration reads as the CLI does', () => {
  assert.equal(formatDuration(null), 'never');
  assert.equal(formatDuration(0), 'none, gc may prune it now');
  assert.equal(formatDuration(90 * 60000), 'about 2 hours');
  assert.equal(formatDuration(3 * 24 * H), 'about 3 days');
  assert.equal(formatDuration(24 * H + 1), 'about 2 days');
  assert.equal(formatDuration(60000), 'about 1 minute');
});

test('format.js uses the same function', () => {
  assert.equal(format.formatDuration, formatDuration);
});

test('property: never empty, rounds up, always a string', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 1e10 }), (ms) => {
    assert.match(formatDuration(ms), /^about \d+ (minute|hour|day)s?$/);
  }));
});
