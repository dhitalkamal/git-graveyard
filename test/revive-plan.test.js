import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fc from 'fast-check';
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

const stash = { kind: 'dropped-stash', id: 's:5555555', key: sha('5'), headline: 'WIP on main: abc first' };
const ghost = { kind: 'ghost-file', id: 'g:6666666', key: sha('6'), headline: 'Staged version of src/cart.js (90 percent match)', guess: { path: 'src/cart.js', score: 90 } };

test('a stash message ends with Graveyard-Revived: <full stash sha> as its own paragraph', () => {
  const plan = planRevive(stash);
  assert.equal(plan.type, 'stash');
  assert.equal(plan.builds, true);
  assert.equal(plan.source, sha('5'));
  assert.equal(plan.message, `graveyard: revive stash 5555555, WIP on main: abc first\n\nRevived from stash commit ${sha('5')}.\n\nGraveyard-Revived: ${sha('5')}\n`);
  assert.equal(plan.base, 'graveyard/dropped-stash-5555555');
});

test('a ghost plan names the blob, the path and the trailer', () => {
  const plan = planRevive(ghost);
  assert.equal(plan.type, 'ghost');
  assert.equal(plan.blob, sha('6'));
  assert.equal(plan.path, 'recovered/6666666/src/cart.js');
  assert.match(plan.message, /^graveyard: revive ghost file 6666666, Staged version of src\/cart\.js/);
  assert.match(plan.message, new RegExp(`\\n\\nRevived from blob ${sha('6')}\\.\\n\\nGraveyard-Revived: ${sha('6')}\\n$`));
});

test('property: git interpret-trailers --parse returns exactly the one trailer', () => {
  fc.assert(fc.property(fc.constantFrom(stash, ghost), fc.string({ maxLength: 60 }), (g, headline) => {
    const plan = planRevive({ ...g, headline });
    assert.ok(!plan.message.split('\n')[0].includes('\n'));
    const out = execFileSync('git', ['interpret-trailers', '--parse'], { input: plan.message, encoding: 'utf8' });
    assert.equal(out, `Graveyard-Revived: ${g.key}\n`);
  }), { numRuns: 40 });
});
