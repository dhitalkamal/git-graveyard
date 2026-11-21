import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { formatTips, parseTips } from '../src/raised.js';

const sha = fc.stringMatching(/^[0-9a-f]{40}$/);
const tip = fc.record({
  ref: fc.stringMatching(/^refs\/heads\/graveyard\/[a-z0-9-]{1,20}$/),
  sha,
  revived: fc.array(sha, { maxLength: 3 }),
});

test('property: format then parse returns the same refs, shas and trailer values', () => {
  fc.assert(fc.property(fc.array(tip, { maxLength: 8 }), (tips) => {
    assert.deepEqual(parseTips(formatTips(tips)), JSON.parse(JSON.stringify(tips)));
  }));
});

test('parses real for-each-ref output with no trailer and with two trailers', () => {
  const out = `refs/heads/graveyard/a\x1f${'1'.repeat(40)}\x1f\x1e\nrefs/heads/graveyard/b\x1f${'2'.repeat(40)}\x1f${'3'.repeat(40)}\n${'4'.repeat(40)}\n\x1e\n`;
  assert.deepEqual(parseTips(out), [
    { ref: 'refs/heads/graveyard/a', sha: '1'.repeat(40), revived: [] },
    { ref: 'refs/heads/graveyard/b', sha: '2'.repeat(40), revived: ['3'.repeat(40), '4'.repeat(40)] },
  ]);
});
