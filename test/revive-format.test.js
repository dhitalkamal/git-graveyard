import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRevive, formatReviveJson, nextCommands, toJson } from '../src/revive-format.js';

const sha = (c) => c.repeat(40);
const lost = (extra = {}) => ({
  branch: 'graveyard/lost-commits-1a2b3c4', id: 'c:1a2b3c4', kind: 'lost-commits', target: `1a2b3c4${'0'.repeat(33)}`,
  commitCount: 1, base: null, unborn: false, unsigned: false, path: null, skipped: 0, ...extra,
});

test('prints git switch, git diff and git cherry-pick with the real branch and target', () => {
  const out = formatRevive(lost());
  assert.equal(out, [
    '[raised] c:1a2b3c4 lost-commits on branch graveyard/lost-commits-1a2b3c4',
    'target: 1a2b3c4',
    '',
    'next:',
    '  git switch graveyard/lost-commits-1a2b3c4',
    '  git diff HEAD...graveyard/lost-commits-1a2b3c4',
    '  git cherry-pick 1a2b3c4',
    '',
  ].join('\n'));
});

test('a 3-commit grave also prints git cherry-pick <base7>..<newest7>', () => {
  const out = formatRevive(lost({ commitCount: 3, base: sha('b'), target: sha('a') }));
  assert.match(out, /^  git cherry-pick bbbbbbb\.\.aaaaaaa$/m);
  assert.match(out, /^  git cherry-pick aaaaaaa$/m);
});

test('a root-commit grave and a one-commit grave leave the range line out', () => {
  assert.doesNotMatch(formatRevive(lost({ commitCount: 3, base: null, target: sha('a') })), /cherry-pick \w+\.\./);
  assert.doesNotMatch(formatRevive(lost({ commitCount: 1, base: sha('b'), target: sha('a') })), /cherry-pick \w+\.\./);
});

test('a ghost result prints recovered file: <path>', () => {
  const path = 'recovered/abcdef0/src/cart.js';
  const out = formatRevive(lost({ kind: 'ghost-file', id: 'g:abcdef0', branch: 'graveyard/ghost-file-abcdef0', path }));
  assert.match(out, /^recovered file: recovered\/abcdef0\/src\/cart\.js$/m);
  assert.doesNotMatch(formatRevive(lost()), /recovered file/);
});

test('[R6.5] the output has no time left, estimate or state', () => {
  const results = [lost(), lost({ commitCount: 3, base: sha('b') }), lost({ path: 'recovered/x/y', kind: 'ghost-file' }), lost({ unborn: true }), lost({ unsigned: true })];
  for (const r of results) {
    const out = formatRevive(r);
    assert.doesNotMatch(out, /time left|estimate|prune|state|dying|safe|\bleft\b/i);
  }
});

test('json is one object with branch, id, kind, target and next', () => {
  const r = lost({ commitCount: 3, base: sha('b'), target: sha('a') });
  const obj = toJson(r);
  assert.deepEqual(Object.keys(obj), ['branch', 'id', 'kind', 'target', 'next']);
  assert.equal(obj.branch, r.branch);
  assert.equal(obj.target, sha('a'));
  assert.deepEqual(obj.next, nextCommands(r));
  assert.ok(Array.isArray(obj.next) && obj.next.length === 4);
  assert.equal(formatReviveJson(r), `${JSON.stringify(obj, null, 2)}\n`);
  assert.doesNotMatch(formatReviveJson(r), /[^\x20-\x7e\n]/);
});

test('an unborn HEAD prints git log <branch> and no git diff or cherry-pick line', () => {
  const out = formatRevive(lost({ unborn: true }));
  assert.match(out, /^  git switch graveyard\/lost-commits-1a2b3c4$/m);
  assert.match(out, /^  git log graveyard\/lost-commits-1a2b3c4$/m);
  assert.doesNotMatch(out, /git diff|cherry-pick/);
});

test('an unsigned recovery commit adds the line "recovery commit is unsigned."', () => {
  assert.match(formatRevive(lost({ unsigned: true })), /^recovery commit is unsigned\.$/m);
  assert.doesNotMatch(formatRevive(lost()), /unsigned/);
});

test('skipped untracked paths are reported', () => {
  assert.match(formatRevive(lost({ skipped: 2 })), /^skipped 2 untracked paths that clash with tracked ones$/m);
  assert.match(formatRevive(lost({ skipped: 1 })), /^skipped 1 untracked path that clashes with a tracked one$/m);
});
