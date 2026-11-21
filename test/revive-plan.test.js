import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planRevive } from '../src/revive-plan.js';

const sha = (c) => c.repeat(40);
const lost = { kind: 'lost-commits', id: 'c:aaaaaaa', key: sha('a'), headline: 'three commits', commits: [{ sha: sha('a') }, { sha: sha('b') }, { sha: sha('c') }] };
const deleted = { kind: 'deleted-branch', id: 'c:ddddddd', key: sha('d'), headline: 'branch feature deleted', commits: [{ sha: sha('d') }, { sha: sha('e') }] };
const ward = { kind: 'ward-snapshot', id: 'w:1111111', key: sha('1'), headline: 'ward: reset', commits: [{ sha: sha('1') }] };

test('a lost commits plan targets the newest commit and builds no commit', () => {
  const plan = planRevive(lost);
  assert.equal(plan.type, 'ref');
  assert.equal(plan.target, sha('a'));
  assert.equal(plan.base, 'graveyard/lost-commits-aaaaaaa');
  assert.equal(plan.builds, false);
  assert.equal(plan.id, 'c:aaaaaaa');
});

test('a deleted branch plan targets the old tip and a ward plan the ward commit', () => {
  assert.equal(planRevive(deleted).target, sha('d'));
  assert.equal(planRevive(deleted).base, 'graveyard/deleted-branch-ddddddd');
  assert.equal(planRevive(ward).target, sha('1'));
  assert.equal(planRevive(ward).base, 'graveyard/ward-snapshot-1111111');
  for (const g of [deleted, ward]) assert.equal(planRevive(g).builds, false);
});
