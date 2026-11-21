import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { stashBranch } from '../src/stash.js';

const branch = fc.stringMatching(/^[a-z][a-z0-9/_-]{0,15}$/);
const rest = fc.string({ maxLength: 30 }).filter((s) => !s.includes('\n'));
const head = fc.constantFrom('WIP on', 'On', 'Merge', 'wip on', 'index on', '');

test('property: only the stash shape is recognized', () => {
  fc.assert(
    fc.property(head, branch, rest, fc.integer({ min: 0, max: 4 }), fc.boolean(), (h, b, r, nParents, indexOk) => {
      const subject = `${h} ${b}: ${r}`;
      const parents = Array.from({ length: nParents }, (_, i) => `p${i}`);
      const subjects = { p1: indexOk ? `index on ${b}: ${r}` : `commit: ${r}` };
      const got = stashBranch({ subject, parents }, (sha) => subjects[sha] ?? '');
      const shaped = (h === 'WIP on' || h === 'On') && (nParents === 2 || nParents === 3) && indexOk;
      assert.equal(got, shaped ? b : null);
    }),
  );
});

test('a stash made on a detached HEAD has no branch but is still a stash', () => {
  const c = { subject: 'WIP on (no branch): 1234567 x', parents: ['a', 'b'] };
  assert.equal(stashBranch(c, () => 'index on (no branch): 1234567 x'), '');
});
