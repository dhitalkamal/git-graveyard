import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowsFor } from '../src/ui/list-rows.js';

const grave = (over = {}) => ({
  id: 'c:abc1234', kind: 'lost-commits', headline: 'add payment retries', origin: 'main', killer: 'git reset --hard',
  diedAt: '2026-11-16T10:30:00.000Z', seenAt: null, totals: { files: 2, added: 30, removed: 4 },
  timeLeft: { ms: 3 * 86400000, rough: false }, ...over,
});

test('rowsFor gives tag, headline, lines and an estimate label per grave', () => {
  const [r] = rowsFor([grave()]);
  assert.equal(r.id, 'c:abc1234');
  assert.equal(r.tag, '[lost]');
  assert.equal(r.headline, 'add payment retries');
  assert.equal(r.size, '2 files, +30 -4');
  assert.equal(r.killer, 'git reset --hard');
  assert.equal(r.died, 'died: 2026-11-16 10:30 UTC');
  assert.equal(r.left, 'time left: about 3 days (estimate)');
});

test('never, unknown killer, raised and seen-at graves read right', () => {
  const rows = rowsFor([
    grave({ timeLeft: { ms: null } }),
    grave({ killer: null, diedAt: null, seenAt: { label: 'stashed at', at: '2026-11-01T00:00:00.000Z' }, kind: 'dropped-stash' }),
    grave({ raisedOn: 'graveyard/lost-abc1234', state: 'raised' }),
  ]);
  assert.equal(rows[0].left, 'time left: never (estimate)');
  assert.equal(rows[1].killer, 'unknown');
  assert.equal(rows[1].died, 'stashed at: 2026-11-01 00:00 UTC');
  assert.equal(rows[1].tag, '[stash]');
  assert.equal(rows[2].left, 'raised on graveyard/lost-abc1234');
});

test('every row text is ASCII', () => {
  const [r] = rowsFor([grave({ headline: 'plain' })]);
  for (const v of Object.values(r)) assert.match(String(v), /^[ -~]*$/);
});
