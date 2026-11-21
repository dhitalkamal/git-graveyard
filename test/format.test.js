import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { formatGrave, formatScan, formatDuration } from '../src/format.js';

const DAY = 86400000;
const HOURS = (n) => n * 3600000;
const T = Date.UTC(2026, 9, 20, 12);

function grave(over = {}) {
  return {
    id: 'c:1a2b3c4', key: '1a2b3c4'.padEnd(40, '0'), kind: 'lost-commits', headline: 'log failed payments',
    origin: 'main', killer: 'reset: moving to HEAD~3', diedAt: T, diedAtLabel: null, seenAt: null,
    commits: [{}, {}, {}], files: [], totals: { files: 2, added: 6, removed: 0 },
    timeLeft: { ms: 2 * DAY, clock: 'reflog', rough: false, estimate: true }, state: 'dying', guess: null, ...over,
  };
}

test('every time left says estimate, a rough one says rough guess', () => {
  const left = fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 400 * DAY }));
  fc.assert(fc.property(left, fc.boolean(), (ms, rough) => {
    const out = formatGrave(grave({ timeLeft: { ms, clock: 'pack', rough, estimate: true } }));
    const line = out.split('\n').find((l) => l.includes('time left:'));
    assert.ok(line, 'has a time left line');
    assert.match(line, /estimate/);
    assert.equal(/rough guess/.test(line), rough && ms !== null);
  }));
});

test('a lost commits grave prints every field', () => {
  assert.equal(formatGrave(grave()), [
    '[lost] c:1a2b3c4  log failed payments',
    '    3 commits on main, 2 files, +6 -0',
    '    killer: reset: moving to HEAD~3',
    '    died: 2026-10-20 12:00 UTC',
    '    time left: about 2 days (estimate), dying',
  ].join('\n'));
});

test('a deleted branch prints last seen', () => {
  const out = formatGrave(grave({ kind: 'deleted-branch', diedAtLabel: 'last seen', killer: 'branch x deleted' }));
  assert.match(out, /^    last seen: 2026-10-20 12:00 UTC$/m);
  assert.doesNotMatch(out, /died:/);
});

test('with no died-at the seen time prints under its own label', () => {
  for (const label of ['stashed at', 'staged at', 'committed at']) {
    const out = formatGrave(grave({ diedAt: null, seenAt: { label, at: T } }));
    assert.match(out, new RegExp(`^    ${label}: 2026-10-20 12:00 UTC$`, 'm'));
    assert.doesNotMatch(out, /died:/);
  }
  assert.match(formatGrave(grave({ diedAt: null })), /^    died: unknown$/m);
});

test('a ghost shows its guessed path and score, not 0 commits', () => {
  const g = grave({
    kind: 'ghost-file', id: 'g:abc1234', commits: [], origin: null, killer: 'never committed', diedAt: null,
    seenAt: { label: 'staged at', at: T }, guess: { path: 'src/cart.js', score: 75 },
    headline: 'Staged version of src/cart.js (75 percent match)', totals: { files: 1, added: 1, removed: 0 },
  });
  const out = formatGrave(g);
  assert.match(out, /^    guess: src\/cart\.js, 75 percent match, 1 file, \+1 -0$/m);
  assert.doesNotMatch(out, /0 commits/);
  assert.match(formatGrave({ ...g, guess: null }), /^    guess: none, owner unknown, 1 file, \+1 -0$/m);
});

test('a ward has no expiry', () => {
  const out = formatGrave(grave({
    kind: 'ward-snapshot', id: 'w:1', timeLeft: { ms: null, clock: 'never', rough: false, estimate: true }, state: 'fresh',
  }));
  assert.match(out, /^    time left: never \(estimate\), fresh$/m);
});

test('durations use days, hours and minutes', () => {
  assert.equal(formatDuration(2 * DAY), 'about 2 days');
  assert.equal(formatDuration(DAY), 'about 1 day');
  assert.equal(formatDuration(5 * 3600000), 'about 5 hours');
  assert.equal(formatDuration(90000), 'about 2 minutes');
  assert.equal(formatDuration(0), 'none, gc may prune it now');
  assert.equal(formatDuration(null), 'never');
});

test('scan output joins graves and is plain ASCII', () => {
  assert.equal(formatScan([]), 'no graves found\n');
  const out = formatScan([grave(), grave({ id: 'c:2' })]);
  assert.equal(out.split('\n\n').length, 2);
  assert.doesNotMatch(out, /[^\x20-\x7e\n]/);
});

test('toJson drops source and turns times into ISO strings', async () => {
  const { toJson } = await import('../src/format.js');
  const g = grave({ source: { pairs: [] }, seenAt: { label: 'staged at', at: T }, commits: [{ sha: 'a', date: T }] });
  const [j] = toJson([g]);
  assert.ok(!('source' in j));
  assert.equal(j.diedAt, '2026-10-20T12:00:00.000Z');
  assert.deepEqual(j.seenAt, { label: 'staged at', at: '2026-10-20T12:00:00.000Z' });
  assert.equal(j.commits[0].date, '2026-10-20T12:00:00.000Z');
  assert.equal(toJson([grave({ diedAt: null, commits: [] })])[0].diedAt, null);
  assert.ok('source' in g, 'the input is not changed');
});

test('durations round up, so a few seconds of drift never drop a day', () => {
  assert.equal(formatDuration(2 * DAY - 5000), 'about 2 days');
  assert.equal(formatDuration(3 * DAY + 1), 'about 4 days');
  assert.equal(formatDuration(3 * DAY), 'about 3 days');
  assert.equal(formatDuration(HOURS(2) - 1000), 'about 2 hours');
  assert.equal(formatDuration(1), 'about 1 minute');
});

test('property: dying holds exactly when the label says 3 days or fewer', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 400 * DAY }), (ms) => {
    const days = Number(formatDuration(ms).match(/about (\d+) day/)?.[1] ?? 0);
    if (days) assert.equal(days <= 3, ms <= 3 * DAY);
  }));
});

test('a raised grave prints raised on <branch> in place of time left and state', () => {
  const out = formatGrave(grave({ raisedOn: 'graveyard/dropped-stash-1a2b3c4' }));
  assert.match(out, /^    raised on graveyard\/dropped-stash-1a2b3c4$/m);
  assert.doesNotMatch(out, /time left|estimate|dying|safe/);
  assert.match(formatGrave(grave({ raisedOn: null })), /time left:/);
});

test('json state is raised and raisedOn is the branch', async () => {
  const { toJson } = await import('../src/format.js');
  const [raised] = toJson([grave({ raisedOn: 'graveyard/x', state: 'dying', commits: [] })]);
  assert.equal(raised.state, 'raised');
  assert.equal(raised.raisedOn, 'graveyard/x');
  const [plain] = toJson([grave({ raisedOn: null, commits: [] })]);
  assert.equal(plain.state, 'dying');
  assert.equal(plain.raisedOn, null);
});
