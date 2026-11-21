import { test } from 'node:test';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { ghostCommit, stashCommit } from '../src/recovery.js';
import { planRevive } from '../src/revive-plan.js';
import { openWriter } from '../src/gitw.js';
import { openRepo } from '../src/repo.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';
import { unbornRepo } from './fixtures/repo-states.js';

async function setup(dir = makeRepo()) {
  const tempDir = makeDir('graveyard-temp-');
  const repo = await openRepo(dir);
  return { dir, repo, tempDir, w: openWriter({ repo, tempDir }), done: () => { removeDir(dir); removeDir(tempDir); } };
}

function ghostGrave(dir, text, path = 'src/new.js') {
  const blob = git(dir, 'hash-object', '-w', '--stdin', { input: text }).trim();
  return { kind: 'ghost-file', id: `g:${blob.slice(0, 7)}`, key: blob, headline: 'Staged version', guess: path ? { path, score: 90 } : null };
}

test('the ghost commit tree is the HEAD tree plus recovered/<sha7>/<path>', async () => {
  const s = await setup();
  try {
    const grave = ghostGrave(s.dir, 'old version\n');
    const head = git(s.dir, 'rev-parse', 'HEAD').trim();
    const { commit } = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.equal(git(s.dir, 'rev-parse', `${commit}^`).trim(), head);
    const changes = git(s.dir, 'diff-tree', '-r', '--name-status', head, commit).trim();
    assert.equal(changes, `A\trecovered/${grave.key.slice(0, 7)}/src/new.js`);
    assert.equal(git(s.dir, 'show', `${commit}:recovered/${grave.key.slice(0, 7)}/src/new.js`), 'old version\n');
    assert.match(git(s.dir, 'log', '-1', '--format=%B', commit), /Graveyard-Revived: [0-9a-f]{40}/);
  } finally { s.done(); }
});

test('[R3.9] the recovered file is not written to the work tree', async () => {
  const s = await setup();
  try {
    const grave = ghostGrave(s.dir, 'old version\n');
    const before = git(s.dir, 'status', '--porcelain', '--ignored');
    const { commit } = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.ok(commit);
    assert.equal(existsSync(join(s.dir, 'recovered')), false);
    assert.equal(git(s.dir, 'status', '--porcelain', '--ignored'), before);
    assert.equal(git(s.dir, 'rev-parse', 'HEAD').trim(), git(s.dir, 'rev-parse', `${commit}^`).trim());
  } finally { s.done(); }
});

function planAt(blob, path) {
  return { type: 'ghost', blob, path, message: 'graveyard: revive ghost file x, y\n\nGraveyard-Revived: x\n', id: 'g:x' };
}

test('[R3.6] fails with PathClash when HEAD has the path with other content and creates nothing', async () => {
  const s = await setup();
  try {
    mkdirSync(join(s.dir, 'src'));
    writeFileSync(join(s.dir, 'src', 'cart.js'), 'x\n');
    git(s.dir, 'add', 'src');
    git(s.dir, 'commit', '-q', '-m', 'add src');
    const other = ghostGrave(s.dir, 'other\n').key;
    const commits = () => git(s.dir, 'rev-list', '--all', '--count').trim();
    const before = commits();
    const clashes = {
      'other content at the same path': 'a.txt',
      'a file where a directory must go': 'a.txt/inside.txt',
      'a tree at the full path': 'src',
      'a nested file where a directory must go': 'src/cart.js/x/y',
    };
    for (const [name, path] of Object.entries(clashes)) {
      await assert.rejects(() => ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planAt(other, path) }), (e) => e.name === 'PathClash' && e.message.includes(`${path} already exists in HEAD`), name);
    }
    assert.equal(commits(), before);
    assert.equal(existsSync(join(s.tempDir, 'index')), false);
    const same = git(s.dir, 'rev-parse', 'HEAD:a.txt').trim();
    const { commit } = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planAt(same, 'a.txt') });
    assert.equal(git(s.dir, 'rev-parse', `${commit}^{tree}`).trim(), git(s.dir, 'rev-parse', 'HEAD^{tree}').trim());
  } finally { s.done(); }
});

test('[R8.3] an unborn HEAD gives a root commit with only the recovered file', async () => {
  const s = await setup(unbornRepo());
  try {
    const grave = ghostGrave(s.dir, 'lonely\n');
    const { commit } = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.equal(git(s.dir, 'rev-list', '--parents', '-1', commit).trim(), commit);
    assert.equal(git(s.dir, 'ls-tree', '-r', '--name-only', commit).trim(), `recovered/${grave.key.slice(0, 7)}/src/new.js`);
    assert.equal(git(s.dir, 'symbolic-ref', 'HEAD').trim(), 'refs/heads/main');
    assert.equal(git(s.dir, 'for-each-ref').trim(), '');
  } finally { s.done(); }
});

function dropStash(dir, { untracked = {} } = {}) {
  writeFileSync(join(dir, 'a.txt'), 'a changed\n');
  for (const [file, text] of Object.entries(untracked)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  git(dir, 'stash', 'push', '-q', ...(Object.keys(untracked).length ? ['-u'] : []));
  const key = git(dir, 'rev-parse', 'stash@{0}').trim();
  git(dir, 'stash', 'drop', '-q');
  return { kind: 'dropped-stash', id: `s:${key.slice(0, 7)}`, key, headline: 'WIP on main: first' };
}

test('the stash recovery commit has the stash tree and the first parent as its only parent', async () => {
  const s = await setup();
  try {
    const grave = dropStash(s.dir);
    const { commit } = await stashCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.equal(git(s.dir, 'rev-list', '--parents', '-1', commit).trim().split(' ').length, 2);
    assert.equal(git(s.dir, 'rev-parse', `${commit}^`).trim(), git(s.dir, 'rev-parse', `${grave.key}^1`).trim());
    assert.equal(git(s.dir, 'rev-parse', `${commit}^{tree}`).trim(), git(s.dir, 'rev-parse', `${grave.key}^{tree}`).trim());
    assert.match(git(s.dir, 'log', '-1', '--format=%s', commit), /^graveyard: revive stash [0-9a-f]{7}, /);
  } finally { s.done(); }
});

test('[R2.8] git diff parent..recovery lists the tracked changes and the untracked file, nothing else', async () => {
  const s = await setup();
  try {
    const grave = dropStash(s.dir, { untracked: { 'notes/ideas.md': 'idea\n', 'top.txt': 'top\n' } });
    const { commit } = await stashCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    const changes = git(s.dir, 'diff-tree', '-r', '--name-status', `${commit}^`, commit).trim().split('\n').sort();
    assert.deepEqual(changes, ['A\tnotes/ideas.md', 'A\ttop.txt', 'M\ta.txt']);
    assert.equal(git(s.dir, 'show', `${commit}:notes/ideas.md`), 'idea\n');
    assert.equal(git(s.dir, 'rev-list', '--parents', '-1', commit).trim().split(' ').length, 2);
  } finally { s.done(); }
});

// a stash-like commit: tracked tree of HEAD, plus a third parent holding the given untracked files
function craftStash(dir, untracked) {
  const idx = join(makeDir('graveyard-craft-'), 'index');
  const env = { GIT_INDEX_FILE: idx };
  for (const [path, text] of Object.entries(untracked)) {
    const blob = git(dir, 'hash-object', '-w', '--stdin', { input: text }).trim();
    git(dir, 'update-index', '--add', '--cacheinfo', `100644,${blob},${path}`, { env });
  }
  const utree = git(dir, 'write-tree', { env }).trim();
  const head = git(dir, 'rev-parse', 'HEAD').trim();
  const tree = git(dir, 'rev-parse', 'HEAD^{tree}').trim();
  const third = git(dir, 'commit-tree', utree, '-m', 'untracked files').trim();
  const index = git(dir, 'commit-tree', tree, '-p', head, '-m', 'index').trim();
  const key = git(dir, 'commit-tree', tree, '-p', head, '-p', index, '-p', third, '-m', 'WIP on main: crafted').trim();
  return { kind: 'dropped-stash', id: `s:${key.slice(0, 7)}`, key, headline: 'crafted' };
}

test('an untracked path equal to a tracked path keeps the tracked blob', async () => {
  const s = await setup();
  try {
    const grave = craftStash(s.dir, { 'a.txt': 'untracked version\n', 'extra.txt': 'extra\n' });
    const { commit, skipped } = await stashCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
    assert.equal(git(s.dir, 'show', `${commit}:a.txt`), 'a\n');
    assert.equal(git(s.dir, 'show', `${commit}:extra.txt`), 'extra\n');
    assert.equal(skipped, 1);
  } finally { s.done(); }
});

test('an untracked path that clashes as file and directory with a tracked path is skipped both ways', async () => {
  const s = await setup();
  try {
    mkdirSync(join(s.dir, 'src'));
    writeFileSync(join(s.dir, 'src', 'x.js'), 'x\n');
    git(s.dir, 'add', 'src');
    git(s.dir, 'commit', '-q', '-m', 'add src');
    const treeBefore = git(s.dir, 'rev-parse', 'HEAD^{tree}').trim();
    for (const bad of ['a.txt/inner.txt', 'src', 'src/x.js/deeper']) {
      const grave = craftStash(s.dir, { [bad]: 'u\n', 'fine.txt': 'ok\n' });
      const { commit, skipped } = await stashCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(grave) });
      assert.equal(skipped, 1, bad);
      assert.equal(git(s.dir, 'show', `${commit}:fine.txt`), 'ok\n');
      assert.equal(git(s.dir, 'rev-parse', `${commit}:src`).trim(), git(s.dir, 'rev-parse', `${treeBefore}:src`).trim(), bad);
      assert.equal(git(s.dir, 'show', `${commit}:a.txt`), 'a\n', bad);
    }
  } finally { s.done(); }
});

test('[R2.5] builds a stash commit and a ghost commit when .git/index is a directory', async () => {
  const s = await setup();
  try {
    const stash = dropStash(s.dir);
    const ghost = ghostGrave(s.dir, 'old\n');
    rmSync(join(s.dir, '.git', 'index'));
    mkdirSync(join(s.dir, '.git', 'index'));
    const a = await stashCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(stash) });
    const b = await ghostCommit({ repo: s.repo, w: s.w, tempDir: s.tempDir, plan: planRevive(ghost) });
    assert.match(a.commit, /^[0-9a-f]{40}$/);
    assert.match(b.commit, /^[0-9a-f]{40}$/);
    assert.equal(statSync(join(s.dir, '.git', 'index')).isDirectory(), true);
  } finally { s.done(); }
});
