import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runWard } from '../src/ward-cli.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { makeDir, removeDir } from './fixtures/repo.js';
import { bareRepo } from './fixtures/repo-states.js';

const sink = () => { const t = { text: '' }; return { write: (s) => { t.text += s; }, t }; };
const snap = { command: 'ward', action: 'snapshot', reason: '' };

test("snapshot outside a repo prints 'not a git repository: <dir>. Run graveyard from inside a repo.' and returns 1; a bare repo and a missing git give their messages and 1", async () => {
  const w = makeWardEnv({ GIT_CEILING_DIRECTORIES: '/' });
  const plain = makeDir('graveyard-plain-');
  const bare = bareRepo();
  try {
    const o = sink(); const e = sink();
    assert.equal(await runWard(snap, { cwd: plain, out: o, err: e, env: { ...w.env, GIT_CEILING_DIRECTORIES: plain.replace(/\/[^/]*$/, '') } }), 1);
    assert.equal(e.t.text, `not a git repository: ${plain}. Run graveyard from inside a repo.\n`);
    const e2 = sink();
    assert.equal(await runWard(snap, { cwd: bare, out: o, err: e2, env: w.env }), 1);
    assert.match(e2.t.text, new RegExp(`^bare repository: ${bare}. Run graveyard ward from a repo with a work tree.`));
    const e3 = sink();
    assert.equal(await runWard(snap, { cwd: plain, out: o, err: e3, env: { ...w.env, GRAVEYARD_REAL_GIT: '/nonexistent/git' } }), 1);
    assert.equal(e3.t.text, 'git not found on PATH. Install git and try again.\n');
    assert.equal(o.t.text, '');
  } finally { removeDir(plain); removeDir(bare); w.cleanup(); }
});

test('a GitRefused error and a failed update-ref give a message that says what to do and return 2', async () => {
  const { GitRefused } = await import('../src/ward-errors.js');
  const { GitFailed } = await import('../src/git.js');
  for (const boom of [new GitRefused(['checkout', 'x'], 'write runner'), new GitFailed('update-ref', 'fatal: cannot lock ref')]) {
    const e = sink();
    const code = await runWard(snap, { cwd: '/x', out: sink(), err: e, snapshot: async () => { throw boom; } });
    assert.equal(code, 2);
    assert.match(e.t.text, /Report this as a bug|Run git fsck/);
  }
});
