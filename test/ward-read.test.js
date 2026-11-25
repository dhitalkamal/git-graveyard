import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runRead } from '../src/ward-read.js';
import { makeArgvProgram } from './fixtures/ward-fakes.js';
import { removeDir } from './fixtures/repo.js';

const setup = (extra = {}) => {
  const fake = makeArgvProgram('realgit');
  const env = { ...process.env, ...fake.env, GRAVEYARD_REAL_GIT: fake.path, ...extra };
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
