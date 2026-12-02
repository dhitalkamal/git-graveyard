import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { showGrave } from '../src/show.js';
import { scan } from '../src/scan.js';
import { UsageError } from '../src/args.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir, makeRepo, git } from './fixtures/repo.js';

const NOW = Date.UTC(2026, 10, 16, 12);
const bin = fileURLToPath(new URL('../bin/graveyard.js', import.meta.url));
let fx;
let graves;
const idOf = (key) => graves.find((g) => g.key === key).id;

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW });
});
after(() => removeDir(fx.dir));

test('show of the stash prints the untracked file as a new file', async () => {
  const out = await showGrave(fx.dir, idOf(fx.stash.sha), { now: NOW });
  assert.match(out, /^\[stash\] s:/);
  assert.match(out, /^diff --git a\/src\/cart\.js b\/src\/cart\.js$/m);
  assert.match(out, /^diff --git a\/notes\/refund-ideas\.md b\/notes\/refund-ideas\.md\nnew file mode 100644$/m);
  assert.match(out, /^\+- partial refunds$/m);
});

test('show of a lost chain lists its commits, then the diff of all of them', async () => {
  const out = await showGrave(fx.dir, idOf(fx.reset3.tip), { now: NOW });
  const commits = out.slice(out.indexOf('commits:'), out.indexOf('diff:'));
  for (const s of ['log failed payments', 'add payment retries', 'add payment client']) assert.match(commits, new RegExp(s));
  assert.ok(commits.indexOf('log failed payments') < commits.indexOf('add payment client'), 'newest first');
  assert.match(out, /^diff --git a\/src\/log\.js b\/src\/log\.js$/m);
  assert.match(out, /^diff --git a\/src\/pay\.js b\/src\/pay\.js$/m);
});

test('show of a ghost with a guess diffs against the guessed file, with its path in the headers', async () => {
  const out = await showGrave(fx.dir, idOf(fx.ghost.blob), { now: NOW });
  assert.match(out, /75 percent match/);
  assert.match(out, /^diff --git a\/src\/cart\.js b\/src\/cart\.js$/m);
  assert.match(out, /^--- a\/src\/cart\.js$/m);
  assert.match(out, /^\+\+\+ b\/src\/cart\.js$/m);
  assert.match(out, /^\+  \/\/ round to cents later$/m);
  assert.doesNotMatch(out, /index [0-9a-f]+\.\.[0-9a-f]+ [0-9]+\n--- a\/[0-9a-f]{40}/);
});

test('show of a ghost with no guess prints the blob as a new file', async () => {
  const dir = makeRepo();
  try {
    const blob = git(dir, 'hash-object', '-w', '--stdin', { input: 'alpha\nbeta\n' }).trim();
    const fake = async () => [{
      id: `g:${blob.slice(0, 7)}`, key: blob, kind: 'ghost-file', headline: 'Staged file, owner unknown', origin: null,
      killer: 'never committed', diedAt: null, diedAtLabel: null, seenAt: null, guess: null, commits: [], files: [],
      totals: { files: 1, added: 2, removed: 0 }, timeLeft: { ms: 1000, clock: 'object', rough: false, estimate: true },
      state: 'dying', source: { pairs: [[null, blob, 'unknown']] },
    }];
    const out = await showGrave(dir, `g:${blob.slice(0, 7)}`, { scan: fake });
    assert.match(out, /^new file mode 100644$/m);
    assert.match(out, /^--- \/dev\/null$/m);
    assert.match(out, /^@@ -0,0 \+1,2 @@$/m);
    assert.match(out, /^\+alpha\n\+beta$/m);
  } finally {
    removeDir(dir);
  }
});

test('an id that matches nothing is a usage error that says what to run', async () => {
  await assert.rejects(showGrave(fx.dir, 'c:ffffff0', { now: NOW }), (e) => e instanceof UsageError
    && e.message === 'no grave matches c:ffffff0. Run graveyard scan to list graves.');
});

test('an id that matches several graves lists them', async () => {
  const fake = async () => [
    { id: 'c:abcd001', key: 'abcd001'.padEnd(40, '0'), kind: 'lost-commits' },
    { id: 'c:abcd002', key: 'abcd002'.padEnd(40, '0'), kind: 'lost-commits' },
  ];
  await assert.rejects(showGrave(fx.dir, 'abcd', { scan: fake }), (e) => e instanceof UsageError
    && e.message === 'abcd matches: c:abcd001, c:abcd002. Use more characters.');
});

test('the CLI maps those errors to exit 1 and prints a usage line for no id', () => {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const run = (args) => spawnSync(process.execPath, [bin, ...args], { cwd: fx.dir, env, encoding: 'utf8' });
  const none = run(['show', 'c:ffffff0']);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /^no grave matches c:ffffff0\. Run graveyard scan to list graves\.\n$/);
  const noId = run(['show']);
  assert.equal(noId.status, 1);
  assert.match(noId.stderr, /^usage: graveyard show <id>/);
  const ok = run(['show', idOf(fx.refactor.tip)]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /part12\.js/);
});

test('show <id> of a raised stash prints it', async () => {
  const own = buildDisasters({ now: NOW });
  try {
    const key = own.stash.sha;
    const tree = git(own.dir, 'rev-parse', 'HEAD^{tree}').trim();
    const tip = git(own.dir, 'commit-tree', tree, '-p', 'HEAD', '-F', '-', { input: `revive\n\nGraveyard-Revived: ${key}\n` }).trim();
    git(own.dir, 'update-ref', 'refs/heads/graveyard/dropped-stash-by-hand', tip);
    const raised = (await scan(own.dir, { now: NOW })).find((g) => g.key === key);
    assert.equal(raised.raisedOn, 'graveyard/dropped-stash-by-hand');
    const out = await showGrave(own.dir, raised.id, { now: NOW });
    assert.match(out, /^\[stash\] s:/);
    assert.match(out, /raised on graveyard\/dropped-stash-by-hand/);
    assert.match(out, /^\+- partial refunds$/m);
  } finally {
    removeDir(own.dir);
  }
});
