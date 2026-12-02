import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { runRead } from '../src/ward-read.js';
import { makeArgvProgram } from './fixtures/ward-fakes.js';
import { removeDir } from './fixtures/repo.js';
import { makeWardEnv } from './fixtures/ward-env.js';

// a temp HOME and no global git config, so these tests never read the real ones
const base = makeWardEnv();
after(() => base.cleanup());

const setup = (extra = {}) => {
  const fake = makeArgvProgram('realgit');
  const env = { ...base.env, ...fake.env, GRAVEYARD_REAL_GIT: fake.path, ...extra };
  return { fake, env, cwd: fake.dir, done: () => removeDir(fake.dir) };
};

test('refuses git commit-tree before it starts git, and the other write forms', async () => {
  const { fake, env, cwd, done } = setup();
  try {
    for (const args of [['commit-tree', 'x'], ['checkout', 'main'], ['update-ref', 'HEAD', 'x'], ['worktree', 'add', 'x'],
      ['symbolic-ref', 'HEAD', 'refs/heads/x'], ['var', 'GIT_EDITOR'], ['config', 'a', 'b'], ['reset', '--hard']]) {
      await assert.rejects(() => runRead(args, { cwd, env }), { name: 'GitRefused' }, args.join(' '));
    }
    assert.deepEqual(fake.calls(), []);
    for (const args of [['rev-parse', 'HEAD'], ['symbolic-ref', '-q', 'HEAD'], ['for-each-ref', '--format=%(refname)'],
      ['diff-tree', '-r', '--name-only', '-z', '--no-renames', 'a', 'b'], ['worktree', 'list', '--porcelain'],
      ['var', 'GIT_AUTHOR_IDENT'], ['var', 'GIT_COMMITTER_IDENT']]) {
      await runRead(args, { cwd, env });
    }
    assert.equal(fake.calls().length, 7);
  } finally { done(); }
});

test('starts the program named by GRAVEYARD_REAL_GIT and sets GRAVEYARD_SHIM_ACTIVE=1 on the child only', async () => {
  const { fake, env, cwd, done } = setup({ GIT_INDEX_FILE: '/x/index', MARK: 'm' });
  try {
    await runRead(['rev-parse', 'HEAD'], { cwd, env });
    const seen = fake.envs()[0];
    assert.equal(seen.GRAVEYARD_SHIM_ACTIVE, '1');
    assert.equal(seen.MARK, 'm');
    assert.equal('GIT_INDEX_FILE' in seen, false);
    assert.equal(seen.LC_ALL, 'C');
    assert.equal(process.env.GRAVEYARD_SHIM_ACTIVE, undefined);
    assert.equal(env.GRAVEYARD_SHIM_ACTIVE, undefined);
  } finally { done(); }
});

test('a bare repo throws BareRepo; a plain directory throws NotARepo; a sha-256 repo reports its format', async (t) => {
  const { openWardRepo } = await import('../src/ward-read.js');
  const { bareRepo, sha256Repo } = await import('./fixtures/repo-states.js');
  const { makeDir, makeRepo } = await import('./fixtures/repo.js');
  const { realpathSync } = await import('node:fs');
  const env = { ...base.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CEILING_DIRECTORIES: '/' };
  const bare = bareRepo();
  const plain = makeDir('graveyard-plain-');
  const repo = makeRepo();
  const sha = sha256Repo();
  try {
    await assert.rejects(() => openWardRepo(bare, { env }), { name: 'BareRepo', message: new RegExp(`bare repository: ${bare}`) });
    await assert.rejects(() => openWardRepo(plain, { env: { ...env, GIT_CEILING_DIRECTORIES: plain.replace(/\/[^/]*$/, '') } }), { name: 'NotARepo' });
    const r = await openWardRepo(repo, { env });
    assert.equal(realpathSync(r.top), realpathSync(repo));
    assert.equal(r.format, 'sha1');
    assert.equal(r.bare, false);
    if (sha) assert.equal((await openWardRepo(sha, { env })).format, 'sha256');
    else t.diagnostic('no sha-256 repo here');
  } finally { for (const d of [bare, plain, repo, sha]) if (d) removeDir(d); }
});

test("isRevision('main') is true and isRevision('src/app.js') is false in a temp repo; odd words reach git as one argument", async () => {
  const { isRevision } = await import('../src/ward-read.js');
  const { makeRepo } = await import('./fixtures/repo.js');
  const repo = makeRepo();
  const env = { ...base.env, GIT_CONFIG_GLOBAL: '/dev/null' };
  try {
    assert.equal(await isRevision('main', { cwd: repo, env }), true);
    assert.equal(await isRevision('HEAD', { cwd: repo, env }), true);
    assert.equal(await isRevision('a.txt', { cwd: repo, env }), false);
    assert.equal(await isRevision('src/app.js', { cwd: repo, env }), false);
    for (const w of ['-x', '--help', 'a\nb', 'x y', '$(touch pwned)', '']) assert.equal(await isRevision(w, { cwd: repo, env }), false, JSON.stringify(w));
    assert.equal(await isRevision('main', { cwd: repo, env: { ...env, GRAVEYARD_REAL_GIT: '/nonexistent/git' } }), false);
    assert.equal(await isRevision('main', { cwd: '/nonexistent/dir', env }), false);
  } finally { removeDir(repo); }
});
