import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { findDeletedBranches } from '../src/branches.js';
import { groupByRef } from '../src/reflog.js';

const names = ['main', 'feature/payments', 'fix/cart', 'spike', 'a'.repeat(40)];
const step = fc.record({
  from: fc.constantFrom(...names),
  to: fc.constantFrom(...names),
  sha: fc.stringMatching(/^[0-9a-f]{40}$/),
  kind: fc.constantFrom('checkout', 'commit'),
});

function headLog(steps) {
  const entries = steps.map((s, i) => ({
    sha: s.sha,
    ref: 'HEAD',
    time: (steps.length - i) * 1000,
    subject: s.kind === 'checkout' ? `checkout: moving from ${s.from} to ${s.to}` : 'commit: work',
    order: i,
  }));
  return groupByRef(entries).get('HEAD') ?? [];
}

test('property: an existing branch is never reported', () => {
  fc.assert(
    fc.property(fc.array(step, { maxLength: 25 }), fc.subarray(names), (steps, existing) => {
      const head = headLog(steps);
      const found = findDeletedBranches(head, new Set(existing));
      const seen = new Set();
      for (const b of found) {
        assert.ok(!existing.includes(b.name));
        assert.ok(!/^[0-9a-f]{40,64}$/.test(b.name), 'a detached sha is not a branch');
        assert.equal(b.killer, `branch ${b.name} deleted`);
        assert.ok(!seen.has(b.name));
        seen.add(b.name);
        const newest = head.find((e) => e.subject.startsWith(`checkout: moving from ${b.name} to `));
        assert.equal(b.tip, newest.older.sha);
        assert.equal(b.lastSeen, newest.time);
      }
    }),
  );
});

test('uses the newest checkout away from the branch', () => {
  const head = headLog([
    { kind: 'checkout', from: 'spike', to: 'main', sha: '3'.repeat(40) },
    { kind: 'commit', from: '', to: '', sha: '2'.repeat(40) },
    { kind: 'checkout', from: 'spike', to: 'main', sha: '1'.repeat(40) },
    { kind: 'commit', from: '', to: '', sha: '0'.repeat(40) },
  ]);
  assert.deepEqual(findDeletedBranches(head, new Set(['main'])), [
    { name: 'spike', tip: '2'.repeat(40), lastSeen: 4000, killer: 'branch spike deleted' },
  ]);
});
