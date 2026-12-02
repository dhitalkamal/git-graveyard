import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overviewFields, changesView, chunk } from '../src/ui/panel.js';
import { parseUnified } from '../src/ui/diff-view.js';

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

const D = 'diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1,2 +1,2 @@\n-old\n+new\n same\n';

test('[R5.5] changesView lists files with +A -R, rows from parseUnified, and the cut notice when truncated', () => {
  const v = changesView({
    grave: { id: 'c:abc1234' }, truncated: true, omittedLines: 1234,
    files: [
      { path: 'a.txt', added: 1, removed: 1, binary: false, diff: D },
      { path: 'big.txt', added: 9000, removed: 0, binary: false, diff: D, cut: true },
      { path: 'late.txt', added: 3, removed: 0, binary: false, diff: null, omitted: true },
      { path: 'x.png', added: 0, removed: 0, binary: true, diff: null },
    ],
  });
  assert.equal(v.notice, 'diff cut: 1234 lines left out. Run graveyard show c:abc1234 for the full diff.');
  assert.deepEqual(v.files.map((f) => f.title), ['a.txt +1 -1', 'big.txt +9000 -0', 'late.txt +3 -0', 'x.png']);
  assert.deepEqual(v.files[0].rows, parseUnified(D));
  assert.equal(v.files[1].note, 'cut here');
  assert.equal(v.files[2].note, 'left out');
  assert.deepEqual(v.files[2].rows, []);
  assert.equal(v.files[3].note, 'binary file');
});

test('changesView with nothing to show, and with no cut', () => {
  assert.deepEqual(changesView({ grave: { id: 'c:1' }, truncated: false, omittedLines: 0, files: [] }), { notice: 'no file changes.', files: [] });
  assert.equal(changesView({ grave: { id: 'c:1' }, truncated: false, omittedLines: 0, files: [{ path: 'a', added: 1, removed: 1, diff: D }] }).notice, null);
});

test('[R5.5] long files come in chunks of 300 rows', () => {
  const body = Array.from({ length: 700 }, (_, i) => `+line ${i}`).join('\n');
  const big = `diff --git a/b b/b\n--- /dev/null\n+++ b/b\n@@ -0,0 +1,700 @@\n${body}\n`;
  const v = changesView({ grave: { id: 'c:1' }, truncated: false, omittedLines: 0, files: [{ path: 'b', added: 700, removed: 0, diff: big }] });
  assert.equal(v.files[0].rows.length, 704);
  assert.deepEqual(chunk(v.files[0].rows, 0).length, 300);
  assert.deepEqual(chunk(v.files[0].rows, 2).length, 104);
  assert.deepEqual(chunk(v.files[0].rows, 3), []);
});
