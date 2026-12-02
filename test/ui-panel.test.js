import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overviewFields } from '../src/ui/panel.js';

const DAY = 86400000;
const grave = (over = {}) => ({
  id: 'c:abc1234', kind: 'lost-commits', headline: 'add payment retries', origin: 'main', killer: 'git reset --hard HEAD~2',
  diedAt: '2026-11-16T10:30:00.000Z', diedAtLabel: null, seenAt: null, guess: null, raisedOn: null,
  totals: { files: 2, added: 30, removed: 4 }, timeLeft: { ms: 10 * DAY, rough: false },
  files: [{ path: 'src/pay.js', status: 'added', added: 26, removed: 0 }, { path: 'src/log.js', status: 'modified', added: 4, removed: 4 }],
  commits: [
    { sha: 'abc1234'.padEnd(40, '0'), subject: 'add payment retries', author: 'Grave Digger', date: '2026-11-16T10:00:00.000Z' },
    { sha: 'def5678'.padEnd(40, '0'), subject: 'add payment client', author: 'Grave Digger', date: '2026-11-15T09:00:00.000Z' },
  ],
  ...over,
});

test('[R5.4] overviewFields has origin, killer, died, files, lines, estimate and the commit lines as graveyard show prints them', () => {
  const f = overviewFields(grave());
  assert.equal(f.title, 'add payment retries');
  assert.equal(f.tag, '[lost] lost commits');
  assert.deepEqual(f.rows, [
    ['branch', 'main'],
    ['killer', 'git reset --hard HEAD~2'],
    ['died', '2026-11-16 10:30 UTC'],
    ['holds', '2 files, +30 -4'],
    ['time left', 'about 10 days (estimate)'],
  ]);
  assert.deepEqual(f.files, ['added src/pay.js +26 -0', 'modified src/log.js +4 -4']);
  assert.deepEqual(f.commits, [
    'abc1234 add payment retries (Grave Digger, 2026-11-16 10:00 UTC)',
    'def5678 add payment client (Grave Digger, 2026-11-15 09:00 UTC)',
  ]);
});

test('unknown killer and branch read unknown; seen-at and raised graves read right', () => {
  const f = overviewFields(grave({ killer: null, origin: null, diedAt: null, seenAt: { label: 'stashed at', at: '2026-11-01T00:00:00.000Z' } }));
  assert.deepEqual(f.rows.slice(0, 3), [['branch', 'unknown'], ['killer', 'unknown'], ['stashed at', '2026-11-01 00:00 UTC']]);
  const r = overviewFields(grave({ raisedOn: 'graveyard/lost-commits-abc1234', state: 'raised' }));
  assert.deepEqual(r.rows.at(-1), ['raised on', 'graveyard/lost-commits-abc1234']);
  const rough = overviewFields(grave({ timeLeft: { ms: DAY, rough: true } }));
  assert.deepEqual(rough.rows.at(-1), ['time left', 'about 1 day (estimate, rough guess), dying']);
});

test('a ghost shows the guess line and no commits', () => {
  const g = overviewFields(grave({ kind: 'ghost-file', commits: [], guess: { path: 'src/cart.js', score: 75 } }));
  assert.equal(g.tag, '[ghost] ghost file');
  assert.deepEqual(g.rows[0], ['guess', 'src/cart.js, 75 percent match']);
  assert.deepEqual(g.commits, []);
  const none = overviewFields(grave({ kind: 'ghost-file', commits: [], guess: null }));
  assert.deepEqual(none.rows[0], ['guess', 'none, owner unknown']);
});
