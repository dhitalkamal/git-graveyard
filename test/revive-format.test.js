import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRevive } from '../src/revive-format.js';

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
