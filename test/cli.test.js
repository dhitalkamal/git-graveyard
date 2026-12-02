import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildDisasters } from './fixtures/disasters.js';
import { tmpdir } from 'node:os';
import { removeDir, makeDir, makeRepo } from './fixtures/repo.js';

const root = new URL('..', import.meta.url);
const bin = fileURLToPath(new URL('bin/graveyard.js', root));
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));

test('--version prints the version from package.json', () => {
  const out = execFileSync(process.execPath, [bin, '--version'], { encoding: 'utf8' });
  assert.equal(out.trim(), pkg.version);
});

const NOW = Date.UTC(2026, 10, 16, 12);

function graveyard(cwd, args = []) {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const r = spawnSync(process.execPath, [bin, ...args], { cwd, env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('graveyard scan in the fixture prints the 3-commit grave', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    for (const args of [['scan'], []]) {
      const r = graveyard(fx.dir, args);
      assert.equal(r.code, 0, r.stderr);
      assert.match(r.stdout, new RegExp(`c:${fx.reset3.tip.slice(0, 7)}`));
      assert.match(r.stdout, /log failed payments/);
      assert.match(r.stdout, /3 commits/);
      assert.match(r.stdout, /reset: moving to HEAD~3/);
      assert.doesNotMatch(r.stdout, /[^\x20-\x7e\n]/);
    }
  } finally {
    removeDir(fx.dir);
  }
});

test('graveyard --remotes shows the force-pushed remote commit, plain scan does not', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const plain = graveyard(fx.dir, ['scan']);
    const withRemotes = graveyard(fx.dir, ['scan', '--remotes']);
    assert.equal(withRemotes.code, 0, withRemotes.stderr);
    assert.doesNotMatch(plain.stdout, /teammate: first try at search/);
    assert.match(withRemotes.stdout, /teammate: first try at search/);
    assert.match(withRemotes.stdout, /fetch: forced-update/);
  } finally {
    removeDir(fx.dir);
  }
});

test('--no-ghosts hides ghost graves', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    assert.match(graveyard(fx.dir, ['scan']).stdout, /\[ghost\]/);
    assert.doesNotMatch(graveyard(fx.dir, ['scan', '--no-ghosts']).stdout, /\[ghost\]/);
  } finally {
    removeDir(fx.dir);
  }
});

test('an unknown flag exits 1 and names it and the valid ones', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const r = graveyard(fx.dir, ['scan', '--cwd-test']);
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /unknown option --cwd-test\. Valid: .*--remotes/);
  } finally {
    removeDir(fx.dir);
  }
});

function envWith(extra = {}) {
  return { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', ...extra };
}

test('outside a repo it prints the message and exits 1', () => {
  const dir = makeDir('graveyard-norepo-');
  try {
    const r = spawnSync(process.execPath, [bin], {
      cwd: dir, encoding: 'utf8', env: envWith({ GIT_CEILING_DIRECTORIES: tmpdir() }),
    });
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^not a git repository: .+\. Run graveyard from inside a repo\.\n$/);
  } finally {
    removeDir(dir);
  }
});

test('with git off PATH it prints the message and exits 1', () => {
  const dir = makeDir('graveyard-nogit-');
  try {
    const r = spawnSync(process.execPath, [bin], { cwd: dir, encoding: 'utf8', env: envWith({ PATH: '' }) });
    assert.equal(r.status, 1);
    assert.equal(r.stderr, 'git not found on PATH. Install git and try again.\n');
  } finally {
    removeDir(dir);
  }
});

test('a git failure mid-scan exits 2 with the first stderr line', async () => {
  const { run } = await import('../src/cli.js');
  const { GitFailed } = await import('../src/git.js');
  const lines = [];
  const code = await run([], {
    scan: async () => { throw new GitFailed('fsck', 'error: bad object\nmore'); },
    out: { write() {} }, err: { write: (s) => lines.push(s) },
  });
  assert.equal(code, 2);
  assert.equal(lines.join(''), 'git fsck failed: error: bad object. Run git fsck to check the repo.\n');
});

test('an empty repo prints no graves found and exits 0', () => {
  const dir = makeRepo();
  try {
    const r = graveyard(dir, []);
    assert.equal(r.code, 0);
    assert.equal(r.stdout, 'no graves found\n');
    assert.equal(graveyard(dir, ['--json']).stdout, '[]\n');
  } finally {
    removeDir(dir);
  }
});

test('--json prints only a JSON array, no source, times as ISO strings', () => {
  const fx = buildDisasters({ now: Date.now() });
  try {
    const r = graveyard(fx.dir, ['--json']);
    assert.equal(r.code, 0, r.stderr);
    const graves = JSON.parse(r.stdout);
    assert.ok(Array.isArray(graves) && graves.length >= 5);
    for (const g of graves) {
      assert.ok(!('source' in g), g.id);
      assert.ok(g.diedAt === null || /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(g.diedAt), g.id);
      if (g.seenAt) assert.match(g.seenAt.at, /^\d{4}-\d\d-\d\dT/);
      for (const c of g.commits) assert.match(c.date, /^\d{4}-\d\d-\d\dT/);
    }
    const lost = graves.find((g) => g.key === fx.reset3.tip);
    assert.equal(lost.diedAt, new Date(Math.floor(fx.reset3.killedAt / 1000) * 1000).toISOString());
  } finally {
    removeDir(fx.dir);
  }
});

test('--dying and --big keep only graves that pass, --sort orders them', () => {
  const fx = buildDisasters({ now: Date.now() });
  try {
    const all = JSON.parse(graveyard(fx.dir, ['--json']).stdout);
    const dying = JSON.parse(graveyard(fx.dir, ['--json', '--dying']).stdout);
    assert.ok(dying.length > 0 && dying.length < all.length);
    for (const g of dying) assert.ok(g.timeLeft.ms !== null && g.timeLeft.ms <= 3 * 86400000, g.id);
    const big = JSON.parse(graveyard(fx.dir, ['--json', '--big']).stdout);
    assert.ok(big.length > 0 && big.length < all.length);
    for (const g of big) assert.ok(g.totals.added + g.totals.removed >= 100 || g.totals.files >= 10, g.id);
    const both = JSON.parse(graveyard(fx.dir, ['--json', '--big', '--dying']).stdout);
    assert.deepEqual(both.map((g) => g.id), big.filter((g) => dying.some((d) => d.id === g.id)).map((g) => g.id));
    const sorted = JSON.parse(graveyard(fx.dir, ['--json', '--sort', 'dying']).stdout);
    const left = sorted.map((g) => g.timeLeft.ms ?? Infinity);
    assert.deepEqual(left, [...left].sort((a, b) => a - b));
    const biggest = JSON.parse(graveyard(fx.dir, ['--json', '--sort=biggest']).stdout);
    assert.equal(biggest[0].id, 'c:' + fx.refactor.tip.slice(0, 7));
  } finally {
    removeDir(fx.dir);
  }
});

test('graveyard revive <id> in the fixture prints the branch and exits 0', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const id = `c:${fx.reset3.tip.slice(0, 7)}`;
    const r = graveyard(fx.dir, ['revive', id]);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, new RegExp(`graveyard/lost-commits-${fx.reset3.tip.slice(0, 7)}`));
    assert.equal(execFileSync('git', ['rev-parse', `refs/heads/graveyard/lost-commits-${fx.reset3.tip.slice(0, 7)}`], { cwd: fx.dir, encoding: 'utf8' }).trim(), fx.reset3.tip);
    assert.doesNotMatch(r.stdout, /[^\x20-\x7e\n]/);
  } finally {
    removeDir(fx.dir);
  }
});

test('graveyard revive with no id exits 1 and prints the usage line', () => {
  const r = graveyard(makeRepo(), ['revive']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /usage: graveyard revive <id> \[--json\]/);
});

test('revive exits 1 for a ReviveError and 2 for IndexGuard and GitRefused', async () => {
  const { run } = await import('../src/cli.js');
  const sink = () => ({ text: '', write(t) { this.text += t; } });
  const code = async (error) => {
    const err = sink();
    const c = await run(['revive', 'c:abc1234'], { cwd: '/', out: sink(), err, revive: async () => { throw error; } });
    return { c, err: err.text };
  };
  const { PathClash } = await import('../src/revive-errors.js');
  const { IndexGuard, GitRefused } = await import('../src/gitw.js');
  assert.equal((await code(new PathClash('g:abc1234', 'x'))).c, 1);
  assert.equal((await code(new IndexGuard('/x', 'bad'))).c, 2);
  assert.equal((await code(new GitRefused(['checkout']))).c, 2);
  assert.match((await code(new PathClash('g:abc1234', 'x'))).err, /already exists in HEAD/);
});

test('a scan warning reaches stderr during revive', async () => {
  const { run } = await import('../src/cli.js');
  const sink = () => ({ text: '', write(t) { this.text += t; } });
  const err = sink();
  const code = await run(['revive', 'c:abc1234'], {
    cwd: '/', out: sink(), err,
    revive: async (dir, id, { warn }) => { warn('gc.pruneExpire is odd'); return { branch: 'graveyard/x', id, kind: 'lost-commits', target: 'a'.repeat(40) }; },
  });
  assert.equal(code, 0);
  assert.match(err.text, /gc\.pruneExpire is odd/);
});

test('graveyard revive --json prints one object and nothing else on stdout; text mode prints the next commands', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const tip = fx.reset3.tip;
    const json = graveyard(fx.dir, ['revive', `c:${tip.slice(0, 7)}`, '--json']);
    assert.equal(json.code, 0, json.stderr);
    const obj = JSON.parse(json.stdout);
    assert.deepEqual(Object.keys(obj), ['branch', 'id', 'kind', 'target', 'next']);
    assert.equal(obj.target, tip);
    assert.equal(obj.next.length, 4);
    assert.match(obj.next[3], /^git cherry-pick [0-9a-f]{7}\.\.[0-9a-f]{7}$/);
    const text = graveyard(fx.dir, ['revive', `c:${fx.refactor.tip.slice(0, 7)}`]);
    assert.equal(text.code, 0, text.stderr);
    assert.match(text.stdout, /\nnext:\n  git switch graveyard\/lost-commits-[0-9a-f]{7}\n  git diff HEAD\.\.\./);
  } finally {
    removeDir(fx.dir);
  }
});

test('ward snapshot in a temp repo returns 0 and prints the saved text; an unknown ward action returns 1', async () => {
  const { run } = await import('../src/cli.js');
  const { makeWardEnv } = await import('./fixtures/ward-env.js');
  const { makeRepo, removeDir } = await import('./fixtures/repo.js');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000' });
  const dir = makeRepo();
  try {
    writeFileSync(join(dir, 'a.txt'), 'edited\n');
    let out = '';
    let err = '';
    const io = { cwd: dir, env: w.env, out: { write: (s) => { out += s; } }, err: { write: (s) => { err += s; } } };
    assert.equal(await run(['ward', 'snapshot', 'before', 'demo'], io), 0);
    assert.match(out, /^saved w:20260921T141320 \(1 file\) as refs\/graveyard\/ward\/20260921T141320\n/);
    assert.equal(await run(['ward', 'snapshot'], io), 0);
    assert.match(out, /already saved as w:20260921T141320/);
    assert.equal(await run(['ward', 'bogus'], io), 1);
    assert.match(err, /unknown ward action bogus/);
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
});

test('run ui calls the injected ui starter with the options', async () => {
  const { run } = await import('../src/cli.js');
  const calls = [];
  const ui = async (opts) => { calls.push(opts); return 0; };
  const code = await run(['ui', '--no-open'], { cwd: '/x', ui, out: { write() {} }, err: { write() {} } });
  assert.equal(code, 0);
  assert.equal(calls.length, 1);
  assert.deepEqual([calls[0].cwd, calls[0].port, calls[0].open], ['/x', 4747, false]);
});
