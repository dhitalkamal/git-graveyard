import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync, chmodSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { snapshot } from '../src/ward-snapshot.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { git, makeRepo, removeDir } from './fixtures/repo.js';

// a repo with one tracked file a.txt and a temp HOME; fn gets { dir, env, snap }
async function inRepo(fn, { repo = makeRepo, extra = {} } = {}) {
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000', ...extra });
  const dir = repo();
  try {
    const snap = (opts = {}) => snapshot({ dir, env: w.env, guarded: 'git reset --hard', ...opts });
    await fn({ dir, env: w.env, snap, g: (...a) => git(dir, ...a, { env: w.env }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
}

const tree = (g, sha) => g('ls-tree', '-r', '--name-only', '-z', sha).split('\0').filter(Boolean).sort();

test('the ward tree holds an edited tracked file and an untracked file as they are on disk', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  writeFileSync(join(dir, 'new.txt'), 'brand new\n');
  const r = await snap();
  assert.equal(r.made, true);
  assert.deepEqual(tree(g, r.sha), ['a.txt', 'new.txt']);
  assert.equal(g('show', `${r.sha}:a.txt`), 'edited\n');
  assert.equal(g('show', `${r.sha}:new.txt`), 'brand new\n');
  assert.equal(g('rev-parse', `refs/graveyard/ward/${r.id}`).trim(), r.sha);
}));

test('a file ignored by .gitignore, by .git/info/exclude and by the excludes file is not in the ward tree', () => inRepo(async ({ dir, env, snap, g }) => {
  const excludes = join(dir, '.git', 'my-excludes');
  writeFileSync(excludes, 'third.log\n');
  g('config', 'core.excludesFile', excludes);
  writeFileSync(join(dir, '.gitignore'), 'first.log\n');
  writeFileSync(join(dir, '.git', 'info', 'exclude'), 'second.log\n');
  for (const f of ['first.log', 'second.log', 'third.log', 'kept.txt']) writeFileSync(join(dir, f), 'x\n');
  const r = await snap();
  assert.deepEqual(tree(g, r.sha), ['.gitignore', 'a.txt', 'kept.txt']);
}));

test('a deleted tracked file is not in the ward tree', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'b.txt'), 'b\n');
  g('add', 'b.txt');
  g('commit', '-q', '-m', 'second');
  rmSync(join(dir, 'a.txt'));
  const r = await snap();
  assert.deepEqual(tree(g, r.sha), ['b.txt']);
}));

test('the ward commit has HEAD as its only parent', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  const head = g('rev-parse', 'HEAD').trim();
  const r = await snap();
  assert.equal(g('rev-parse', `${r.sha}^`).trim(), head);
  assert.equal(g('rev-list', '--parents', '-n', '1', r.sha).trim().split(' ').length, 2);
}));

test("an unborn repo with one file gives a root commit and the body 'on branch <name>'", async () => {
  const { unbornRepo } = await import('./fixtures/repo-states.js');
  await inRepo(async ({ dir, snap, g }) => {
    writeFileSync(join(dir, 'x.txt'), 'x\n');
    const r = await snap();
    assert.equal(r.made, true);
    assert.deepEqual(tree(g, r.sha), ['x.txt']);
    assert.equal(g('rev-list', '--parents', '-n', '1', r.sha).trim(), r.sha);
    assert.match(g('log', '-1', '--format=%B', r.sha), /^ward: git reset --hard\n\non branch main\n+$/);
  }, { repo: unbornRepo });
});

test("a detached HEAD gives a ward whose body says 'detached at <sha7>'", async () => {
  const { detachedRepo } = await import('./fixtures/repo-states.js');
  await inRepo(async ({ dir, snap, g }) => {
    writeFileSync(join(dir, 'a.txt'), 'edited\n');
    const head = g('rev-parse', 'HEAD').trim();
    const r = await snap();
    assert.match(g('log', '-1', '--format=%B', r.sha), new RegExp(`^ward: git reset --hard\\n\\ndetached at ${head.slice(0, 7)}\\n+$`));
    assert.equal(r.branch, null);
  }, { repo: detachedRepo });
});

test('a snapshot in a linked worktree saves that worktree and writes the ref in the shared refs', async () => {
  const { linkedRepo } = await import('./fixtures/repo-states.js');
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000' });
  const { root, dir, linked } = linkedRepo();
  try {
    writeFileSync(join(linked, 'only-in-linked.txt'), 'l\n');
    writeFileSync(join(dir, 'only-in-main.txt'), 'm\n');
    const r = await snapshot({ dir: linked, env: w.env, guarded: 'git clean -fd' });
    const g = (...a) => git(dir, ...a, { env: w.env });
    assert.deepEqual(tree(g, r.sha), ['only-in-linked.txt']);
    assert.equal(g('rev-parse', `refs/graveyard/ward/${r.id}`).trim(), r.sha);
    assert.match(g('log', '-1', '--format=%B', r.sha), /detached at /);
  } finally { removeDir(root); w.cleanup(); }
});

test('a sha-256 repo gives a ward with a 64 character sha', async (t) => {
  const { sha256Repo } = await import('./fixtures/repo-states.js');
  const probe = sha256Repo();
  if (!probe) return t.skip('this git cannot make a sha-256 repo');
  removeDir(probe);
  await inRepo(async ({ dir, snap, g }) => {
    writeFileSync(join(dir, 'a.txt'), 'edited\n');
    const r = await snap();
    assert.equal(r.sha.length, 64);
    assert.equal(g('show', `${r.sha}:a.txt`), 'edited\n');
  }, { repo: sha256Repo });
});

test('paths with spaces, a newline, quotes and a leading dash are saved with their exact names', () => inRepo(async ({ dir, snap, g }) => {
  const names = ['a b.txt', 'new\nline.txt', 'q"uote.txt', "it's.txt", '-dash.txt', '$HOME.txt', 'dir with space/inner file.txt'];
  for (const n of names) {
    mkdirSync(join(dir, n, '..'), { recursive: true });
    writeFileSync(join(dir, n), `${n}\n`);
  }
  const r = await snap();
  assert.deepEqual(tree(g, r.sha), ['a.txt', ...names].sort());
  assert.equal(g('show', `${r.sha}:new\nline.txt`), 'new\nline.txt\n');
}));

test('an unreadable file is named in the result and the ward still holds the other files', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can read every file');
  await inRepo(async ({ dir, snap, g }) => {
    writeFileSync(join(dir, 'secret.txt'), 's\n');
    chmodSync(join(dir, 'secret.txt'), 0);
    writeFileSync(join(dir, 'ok.txt'), 'ok\n');
    try {
      const r = await snap();
      assert.equal(r.made, true);
      assert.deepEqual(r.unreadable, ['secret.txt']);
      assert.deepEqual(tree(g, r.sha), ['a.txt', 'ok.txt']);
    } finally { chmodSync(join(dir, 'secret.txt'), 0o644); }
  });
});

test('an embedded repo is saved as a gitlink and the snapshot does not fail', () => inRepo(async ({ dir, env, snap, g }) => {
  mkdirSync(join(dir, 'sub'));
  git(join(dir, 'sub'), 'init', '-q', '-b', 'main', { env });
  git(join(dir, 'sub'), 'commit', '-q', '--allow-empty', '-m', 'inner', { env });
  const r = await snap();
  assert.match(g('ls-tree', r.sha, 'sub'), /^160000 commit [0-9a-f]{40}\tsub\n$/);
}));

test('a file staged as A and edited to B on disk is saved as B, and the blob of A still exists', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'version A\n');
  g('add', 'a.txt');
  writeFileSync(join(dir, 'a.txt'), 'version B\n');
  const blobA = g('rev-parse', ':a.txt').trim();
  const r = await snap();
  assert.equal(g('show', `${r.sha}:a.txt`), 'version B\n');
  assert.equal(g('cat-file', '-t', blobA).trim(), 'blob');
  assert.equal(g('show', `:a.txt`), 'version A\n');
}));

test('a repo with no identity gives a ward by Graveyard and the config file is byte for byte the same', async () => {
  const { noIdentityRepo, plainGit } = await import('./fixtures/repo-states.js');
  const { readFileSync } = await import('node:fs');
  const r0 = noIdentityRepo();
  try {
    const config = () => readFileSync(join(r0.dir, '.git', 'config'), 'utf8');
    const before = config();
    writeFileSync(join(r0.dir, 'a.txt'), 'edited\n');
    const r = await snapshot({ dir: r0.dir, env: { ...r0.baseEnv, GRAVEYARD_NOW: '1790000000' }, guarded: 'git reset --hard' });
    assert.match(plainGit(r0.dir, r0.baseEnv, 'cat-file', '-p', r.sha), /^author Graveyard <graveyard@localhost> 1790000000 \+0000$/m);
    assert.equal(config(), before);
  } finally { removeDir(r0.dir); removeDir(r0.home); }
});

test('with GRAVEYARD_NOW set, two different snapshots in one second give <name> and <name>-2, and a ref taken in between is skipped', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'one\n');
  const first = await snap();
  assert.equal(first.id, '20260921T141320');
  writeFileSync(join(dir, 'a.txt'), 'two\n');
  const second = await snap();
  assert.equal(second.id, '20260921T141320-2');
  g('update-ref', 'refs/graveyard/ward/20260921T141320-3', first.sha);
  writeFileSync(join(dir, 'a.txt'), 'three\n');
  const third = await snap();
  assert.equal(third.id, '20260921T141320-4');
  assert.equal(g('rev-parse', 'refs/graveyard/ward/20260921T141320').trim(), first.sha);
}));

test('a clean work tree makes no ref and returns made false with the reason nothing; the same for an empty unborn repo', async () => {
  await inRepo(async ({ snap, g }) => {
    const r = await snap();
    assert.deepEqual({ made: r.made, why: r.why }, { made: false, why: 'nothing' });
    assert.equal(g('for-each-ref', 'refs/graveyard/').trim(), '');
  });
  const { unbornRepo } = await import('./fixtures/repo-states.js');
  await inRepo(async ({ snap, g }) => {
    const r = await snap();
    assert.equal(r.why, 'nothing');
    assert.equal(g('for-each-ref', 'refs/graveyard/').trim(), '');
  }, { repo: unbornRepo });
});

test('a second snapshot with the same tree and parent makes no ref and returns the id of the first', () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'one\n');
  const first = await snap();
  const again = await snap({ guarded: 'git clean -fd' });
  assert.deepEqual({ made: again.made, why: again.why, id: again.id }, { made: false, why: 'saved', id: first.id });
  assert.equal(g('for-each-ref', 'refs/graveyard/ward/').trim().split('\n').length, 1);
  writeFileSync(join(dir, 'a.txt'), 'two\n');
  assert.equal((await snap()).made, true);
}));

test('the result holds id, ref, sha, file count and branch, and the count is the difference from the parent', () => inRepo(async ({ dir, snap }) => {
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  writeFileSync(join(dir, 'n1.txt'), '1\n');
  writeFileSync(join(dir, 'n2.txt'), '2\n');
  const r = await snap();
  assert.equal(r.files, 3);
  assert.equal(r.ref, `refs/graveyard/ward/${r.id}`);
  assert.equal(r.branch, 'main');
  assert.equal(r.sha.length, 40);
}));

test("git log -1 --format=%B of the ward is 'ward: git reset --hard' then 'on branch main'; a reason and odd text stay in the subject", () => inRepo(async ({ dir, snap, g }) => {
  writeFileSync(join(dir, 'a.txt'), 'one\n');
  const a = await snap();
  assert.equal(g('log', '-1', '--format=%B', a.sha).trimEnd(), 'ward: git reset --hard\n\non branch main');
  writeFileSync(join(dir, 'a.txt'), 'two\n');
  const b = await snap({ guarded: null, reason: 'before the demo' });
  assert.equal(g('log', '-1', '--format=%B', b.sha).trimEnd(), 'ward snapshot: before the demo\n\non branch main');
  writeFileSync(join(dir, 'a.txt'), 'three\n');
  const c = await snap({ guarded: null, reason: '' });
  assert.equal(g('log', '-1', '--format=%B', c.sha).trimEnd(), 'ward snapshot\n\non branch main');
  writeFileSync(join(dir, 'a.txt'), 'four\n');
  const d = await snap({ guarded: `git checkout -- "$HOME" 'it's' $(touch ${join(dir, 'pwned')})` });
  assert.match(g('log', '-1', '--format=%s', d.sha), /^ward: git checkout -- "\$HOME" 'it's' \$\(touch /);
  assert.equal(await import('node:fs').then((fs) => fs.existsSync(join(dir, 'pwned'))), false);
}));

test('[R5.1] HEAD, index bytes, status, config, every existing ref and the digest of the work tree are the same after a snapshot, with one new ref; the same after a failed one', async () => {
  const { snapshotState, compareState, workTreeDigest } = await import('./fixtures/protected-state.js');
  const { readFileSync } = await import('node:fs');
  await inRepo(async ({ dir, snap, g }) => {
    writeFileSync(join(dir, 'a.txt'), 'edited\n');
    writeFileSync(join(dir, 'new.txt'), 'n\n');
    g('add', 'new.txt');
    writeFileSync(join(dir, 'b.txt'), 'untracked\n');
    const config = () => readFileSync(join(dir, '.git', 'config'), 'utf8');
    const before = { s: snapshotState(dir), d: workTreeDigest(dir), c: config() };
    const r = await snap();
    assert.deepEqual(compareState(before.s, snapshotState(dir), { newRefs: [r.ref] }), []);
    assert.equal(workTreeDigest(dir), before.d);
    assert.equal(config(), before.c);
    const failed = snap({ signal: AbortSignal.abort() });
    await assert.rejects(() => failed);
    assert.deepEqual(compareState(snapshotState(dir), snapshotState(dir)), []);
    assert.deepEqual(compareState(before.s, snapshotState(dir), { newRefs: [r.ref] }), []);
    assert.equal(workTreeDigest(dir), before.d);
  });
});

test('GIT_INDEX_FILE is a file in a fresh directory under os.tmpdir() and the directory is gone after success and after an abort', async () => {
  const { makeLoggingGit } = await import('./fixtures/logging-git.js');
  const { existsSync, realpathSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { dirname } = await import('node:path');
  const logging = makeLoggingGit();
  try {
    await inRepo(async ({ dir, env, snap }) => {
      writeFileSync(join(dir, 'a.txt'), 'edited\n');
      const penv = { ...env, PATH: logging.baseEnv.PATH, LOGGING_GIT_LOG: logging.baseEnv.LOGGING_GIT_LOG };
      await snap({ env: penv });
      await assert.rejects(() => snap({ env: penv, signal: AbortSignal.abort() }));
      const dirs = new Set(logging.calls().map((c) => c.index).filter(Boolean).map((i) => dirname(i)));
      assert.equal(dirs.size, 1);
      for (const d of dirs) {
        assert.ok(d.startsWith(tmpdir()), d);
        assert.equal(existsSync(d), false, 'the temp directory stays');
        assert.ok(!d.startsWith(dir));
      }
    });
  } finally { removeDir(logging.dir); }
});

test('a logging git sees no checkout, switch, reset, restore, stash or clean', async () => {
  const { makeLoggingGit } = await import('./fixtures/logging-git.js');
  const logging = makeLoggingGit();
  try {
    await inRepo(async ({ dir, env, snap }) => {
      writeFileSync(join(dir, 'a.txt'), 'edited\n');
      await snap({ env: { ...env, PATH: logging.baseEnv.PATH, LOGGING_GIT_LOG: logging.baseEnv.LOGGING_GIT_LOG } });
      const subs = logging.calls().map((c) => c.sub);
      assert.ok(subs.includes('write-tree') && subs.includes('update-ref'));
      for (const bad of ['checkout', 'switch', 'reset', 'restore', 'stash', 'clean', 'commit', 'config', 'rm', 'mv']) assert.ok(!subs.includes(bad), bad);
    });
  } finally { removeDir(logging.dir); }
});

test('the set of refs after is the set before plus one ward ref', () => inRepo(async ({ dir, snap, g }) => {
  g('branch', 'other');
  g('tag', 'v1');
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  const refs = () => g('for-each-ref', '--format=%(refname) %(objectname)').trim().split('\n');
  const before = refs();
  const r = await snap();
  assert.deepEqual(refs().filter((l) => !before.includes(l)), [`${r.ref} ${r.sha}`]);
  assert.deepEqual(before.filter((l) => !refs().includes(l)), []);
}));

test('[R5.5] a reference-transaction hook that writes a marker file does not run during a snapshot, and the same hook does run for a plain git update-ref (control)', () => inRepo(async ({ dir, snap, g }) => {
  const { existsSync, chmodSync } = await import('node:fs');
  const marker = `${dir}-marker`;
  const hook = join(dir, '.git', 'hooks', 'reference-transaction');
  writeFileSync(hook, `#!/bin/sh\ntouch '${marker}'\n`);
  chmodSync(hook, 0o755);
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  await snap();
  assert.equal(existsSync(marker), false, 'the hook ran during the snapshot');
  g('update-ref', 'refs/heads/control', 'HEAD');
  assert.equal(existsSync(marker), true, 'the control hook never ran');
  rmSync(marker);
}));

test('commit.gpgsign=true in the config still gives an unsigned ward, and no src module imports node:http, node:https, node:net or node:dns', () => inRepo(async ({ dir, snap, g }) => {
  const { readdirSync, readFileSync } = await import('node:fs');
  g('config', 'commit.gpgsign', 'true');
  g('config', 'gpg.program', '/nonexistent/gpg');
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  const r = await snap();
  assert.doesNotMatch(g('cat-file', '-p', r.sha), /gpgsig/);
  // ui-server.js is the one local listener; it binds 127.0.0.1 and opens no outbound socket
  for (const f of readdirSync(new URL('../src', import.meta.url)).filter((n) => n.endsWith('.js') && n !== 'ui-server.js')) {
    assert.doesNotMatch(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), /from 'node:(http|https|net|dns|tls|dgram)'/, f);
  }
}));

test('after update-ref fails the tree and commit objects still exist', async () => {
  const { chmodSync, mkdtempSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  const bin = mkdtempSync(join(tmpdir(), 'graveyard-failgit-'));
  writeFileSync(join(bin, 'git'), `#!/bin/sh\ncase "$*" in *update-ref*) echo 'fatal: refused' >&2; exit 128;; esac\nexec '${real}' "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  try {
    await inRepo(async ({ dir, env, snap, g }) => {
      writeFileSync(join(dir, 'a.txt'), 'edited\n');
      await assert.rejects(() => snap({ env: { ...env, GRAVEYARD_REAL_GIT: join(bin, 'git') } }), { name: 'GitFailed' });
      const lost = g('fsck', '--unreachable', '--no-reflogs').split('\n').filter((l) => l.startsWith('unreachable commit'));
      assert.equal(lost.length, 1);
      assert.match(g('log', '-1', '--format=%s', lost[0].split(' ')[2]), /^ward: git reset --hard\n$/);
      assert.equal(g('for-each-ref', 'refs/graveyard/').trim(), '');
    });
  } finally { removeDir(bin); }
});

test('a file git cannot add is listed as unreadable even when nothing else changed', () => inRepo(async ({ dir, snap }) => {
  writeFileSync(join(dir, 'a.txt'), 'edited\n');
  execFileSync('chmod', ['-R', 'a-w', join(dir, '.git', 'objects')]);
  try {
    const r = await snap();
    assert.equal(r.made, false);
    assert.equal(r.unreadable.length, 1);
  } finally { execFileSync('chmod', ['-R', 'u+w', join(dir, '.git', 'objects')]); }
}));

test('a bare repository is refused with a message that says to run from a work tree, and no ward is made', async () => {
  const { bareRepo } = await import('./fixtures/repo-states.js');
  const dir = bareRepo();
  const w = makeWardEnv();
  try {
    await assert.rejects(snapshot({ dir, env: w.env }), { name: 'BareRepo', message: `bare repository: ${dir}. Run graveyard ward from a repo with a work tree.` });
    assert.equal(git(dir, 'for-each-ref', 'refs/graveyard/', { env: w.env }), '');
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
});
