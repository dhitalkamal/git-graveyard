import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseReflog, formatReflog } from '../src/reflog.js';

const hex = fc.stringMatching(/^[0-9a-f]{40}$/);
const ref = fc.oneof(
  fc.constant('HEAD'),
  fc.stringMatching(/^refs\/(heads|remotes\/origin)\/[a-z][a-z0-9/_-]{0,15}$/),
);
const subject = fc.string({ maxLength: 60 }).filter((s) => !/[\x1e\x1f\n]/.test(s));
const entry = fc.record({
  sha: hex,
  ref,
  time: fc.integer({ min: 0, max: 4e9 }).map((s) => s * 1000),
  subject,
});

test('property: format then parse returns the same entries', () => {
  fc.assert(
    fc.property(fc.array(entry, { maxLength: 30 }), (entries) => {
      const parsed = parseReflog(formatReflog(entries));
      assert.deepEqual(parsed.map(({ order, ...e }) => e), entries.map((e) => ({ ...e })));
      assert.deepEqual(parsed.map((e) => e.order), entries.map((_, i) => i));
    }),
  );
});

test('parses a real line with a selector time', () => {
  const out = 'eb00e34fa557347cb43459405dab47f72d5f2195\x1frefs/heads/main@{1700002000}\x1freset: moving to HEAD~2\x1e\n';
  assert.deepEqual(parseReflog(out), [{
    sha: 'eb00e34fa557347cb43459405dab47f72d5f2195',
    ref: 'refs/heads/main',
    time: 1700002000000,
    subject: 'reset: moving to HEAD~2',
    order: 0,
  }]);
});
