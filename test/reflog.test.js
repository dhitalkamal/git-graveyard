import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseReflog, formatReflog, readReflog } from '../src/reflog.js';
import { openRepo } from '../src/repo.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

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

test('the reset entry time comes from the reflog, not the commit date', async () => {
  const now = Date.UTC(2026, 10, 16, 12);
  const fx = buildDisasters({ now });
  try {
    const log = await readReflog(await openRepo(fx.dir));
    const main = log.byRef.get('refs/heads/main');
    const i = main.findIndex((x) => x.subject === 'reset: moving to HEAD~3');
    assert.equal(main[i].time, fx.reset3.killedAt);
    assert.equal(main[i + 1].sha, fx.reset3.tip, 'next older entry holds the lost tip');
    assert.equal(main[i].older, main[i + 1]);
    for (const list of log.byRef.values()) {
      for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].time >= list[i].time);
    }
    assert.ok(log.byRef.has('HEAD'));
  } finally {
    removeDir(fx.dir);
  }
});
