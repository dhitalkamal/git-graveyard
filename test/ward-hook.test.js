import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { runHook } from '../src/ward-hook.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { makeSlowProgram } from './fixtures/ward-fakes.js';
import { claudeBash, shell } from './fixtures/hook-payloads.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';

// a private temp folder, so counting ward temp directories ignores other test files running at once
process.env.TMPDIR = makeDir('graveyard-private-tmp-');
after(() => removeDir(process.env.TMPDIR));

const sink = () => { const t = { text: '' }; return { write: (s) => { t.text += s; }, t }; };
const feed = (payload) => Readable.from([typeof payload === 'string' ? payload : JSON.stringify(payload)]);

async function inRepo(fn, extra = {}) {
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000', ...extra });
  const dir = makeRepo();
  try {
    const out = sink();
    const err = sink();
    const run = (payload, opts = {}) => runHook({ stdin: feed(payload), cwd: dir, env: w.env, out, err, ...opts });
    await fn({ dir, env: w.env, out, err, run, g: (...a) => git(dir, ...a, { env: w.env }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

test('a Kiro event with git reset --hard makes a ward, prints one line on stderr and nothing on stdout; the Claude Code event does the same', () => inRepo(async ({ dir, out, err, run, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'edit one\n');
  assert.equal(await run(shell('git reset --hard', dir)), 0);
  assert.match(err.t.text, /^graveyard: saved w:\S+ before git reset --hard\. Raise it with: graveyard revive w:\S+\n$/);
  assert.equal(out.t.text, '');
  assert.equal(g('for-each-ref', 'refs/graveyard/ward/').trim().split('\n').length, 1);
  writeFileSync(join(dir, 'a.txt'), 'edit two\n');
  err.t.text = '';
  assert.equal(await run(claudeBash('git reset --hard', dir)), 0);
  assert.match(err.t.text, /^graveyard: saved w:\S+ before git reset --hard\. Raise it with: graveyard revive w:\S+\n$/);
  assert.equal(out.t.text, '');
  assert.equal(g('for-each-ref', 'refs/graveyard/ward/').trim().split('\n').length, 2);
}));

test('a git status event, a write event, an empty stdin and a payload that is not JSON make no ward and print nothing', () => inRepo(async ({ dir, out, err, run, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'edit\n');
  const payloads = [
    shell('git status', dir),
    { ...shell('git reset --hard', dir), tool_name: 'write' },
    { ...shell('git reset --hard', dir), hook_event_name: 'postToolUse' },
    '',
    'git reset --hard',
    '{"tool_name": ',
  ];
  for (const p of payloads) assert.equal(await run(p), 0);
  assert.equal(err.t.text, '');
  assert.equal(out.t.text, '');
  assert.equal(g('for-each-ref', 'refs/graveyard/ward/'), '');
}));

test('[R8.6] the exit code is 0 for a bad payload, a missing repo, a missing cwd, a missing git, a failed snapshot, a guard that throws and a stdin that fails; a failed snapshot prints one warning that says the command runs anyway', () => inRepo(async ({ dir, env, err, run }) => {
  writeFileSync(join(dir, 'a.txt'), 'edit\n');
  const plain = makeDir('graveyard-plain-');
  try {
    const ceiling = { ...env, GIT_CEILING_DIRECTORIES: dirname(plain) };
    assert.equal(await run('{{{'), 0);
    assert.equal(await run(shell('git reset --hard', plain), { env: ceiling }), 0);
    assert.equal(await run(shell('git reset --hard', join(plain, 'missing'))), 0);
    assert.equal(err.t.text, '');
    assert.equal(await run(shell('git reset --hard', dir), { env: { ...env, GRAVEYARD_REAL_GIT: '/nonexistent/git' } }), 0);
    assert.equal(err.t.text, 'graveyard: ward failed: git not found on PATH. Install git and try again. The command runs anyway.\n');
    err.t.text = '';
    assert.equal(await run(shell('git reset --hard', dir), { guard: async () => { throw new Error('boom'); } }), 0);
    assert.equal(err.t.text, 'graveyard: ward failed: boom. The command runs anyway.\n');
    const broken = new Readable({ read() { this.destroy(new Error('stdin broke')); } });
    assert.equal(await run('', { stdin: broken }), 0);
  } finally { removeDir(plain); }
}));

test('a payload over 1 MiB does nothing, a stdin that never ends is dropped at the read limit, and the slow git ends the hook with a warning and exit 0 within the limit', () => inRepo(async ({ dir, env, err, run, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'edit\n');
  const big = { ...shell('git reset --hard', dir), pad: 'x'.repeat(1024 * 1024) };
  assert.equal(await run(big), 0);
  assert.equal(err.t.text, '');
  assert.equal(g('for-each-ref', 'refs/graveyard/ward/'), '');
  const t0 = Date.now();
  const never = new Readable({ read() {} });
  assert.equal(await run('', { stdin: never, readMs: 50 }), 0);
  assert.ok(Date.now() - t0 < 1000);
  never.destroy();
  const slow = makeSlowProgram();
  try {
    const t1 = Date.now();
    assert.equal(await run(shell('git reset --hard', dir), { env: { ...env, GRAVEYARD_REAL_GIT: slow.path, GRAVEYARD_WARD_TIMEOUT_MS: '50' } }), 0);
    assert.ok(Date.now() - t1 < 1000);
    assert.equal(err.t.text, 'graveyard: ward failed: it took longer than 0.05 seconds. The command runs anyway.\n');
  } finally { removeDir(slow.dir); }
}));

test('after a hook run the temp HOME is empty and the temp directory of the run is gone', () => inRepo(async ({ dir, run, env }) => {
  const wardDirs = () => readdirSync(tmpdir()).filter((n) => n.startsWith('graveyard-ward-')).length;
  const before = wardDirs();
  writeFileSync(join(dir, 'a.txt'), 'edit\n');
  assert.equal(await run(shell('git reset --hard', dir)), 0);
  assert.equal(wardDirs(), before);
  assert.deepEqual(readdirSync(env.HOME), []);
  assert.deepEqual(readdirSync(env.GRAVEYARD_HOME), []);
}));
