import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { revive } from '../src/revive.js';
import { Pruned, ReviveError } from '../src/revive-errors.js';
import { scan } from '../src/scan.js';
import { bareRepo } from './fixtures/repo-states.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';
import { NOW, countObjects, fake, reviveChecked, withDisasters } from './fixtures/revive-helpers.js';

test('a bare repo gives BareRepo with the documented message and creates nothing', async () => {
  const dir = bareRepo();
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { warn: () => {} }), (e) => e.name === 'BareRepo'
      && e.message === `bare repository: ${dir}. Run graveyard revive from a repo with a work tree.`);
    assert.equal(git(dir, 'for-each-ref').trim(), '');
  } finally { removeDir(dir); }
});

test('outside a repo the message is not a git repository: <dir>. Run graveyard from inside a repo.', async () => {
  const dir = makeDir('graveyard-plain-');
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { warn: () => {} }), (e) => e.name === 'NotARepo'
      && e.message === `not a git repository: ${dir}. Run graveyard from inside a repo.`);
  } finally { removeDir(dir); }
});

test('without git on PATH the message is git not found on PATH', async () => {
  const dir = makeDir('graveyard-plain-');
  try {
    await assert.rejects(() => revive(dir, 'c:1234567', { baseEnv: { PATH: dir }, warn: () => {} }), (e) => e.name === 'GitMissing'
      && e.message === 'git not found on PATH. Install git and try again.');
  } finally { removeDir(dir); }
});

test('[R7.3] an ambiguous id lists every candidate with kind and headline and creates nothing', async () => {
  const dir = makeRepo();
  try {
    const graves = [fake('lost-commits', `abcd${'1'.repeat(36)}`, 'first work'), fake('deleted-branch', `abcd${'2'.repeat(36)}`, 'branch x deleted')];
    const before = git(dir, 'for-each-ref');
    await assert.rejects(() => revive(dir, 'abcd', { scan: async () => graves }), (e) => e.name === 'UsageError'
      && e.message === 'abcd matches 2 graves:\n  c:abcd111 lost-commits first work\n  c:abcd222 deleted-branch branch x deleted\nUse more characters.');
    assert.equal(git(dir, 'for-each-ref'), before);
  } finally { removeDir(dir); }
});

test('an unknown id says no grave matches and how to list graves', async () => {
  const dir = makeRepo();
  try {
    await assert.rejects(() => revive(dir, 'c:deadbee', { scan: async () => [] }), (e) => e.name === 'UsageError'
      && e.message === 'no grave matches c:deadbee. Run graveyard scan to list graves.');
  } finally { removeDir(dir); }
});
test('the 3-commit reset grave is revived on graveyard/lost-commits-<sha7> at the newest commit with no new commit', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'lost-commits' && g.key === fx.reset3.tip);
    const objectsBefore = countObjects(fx.dir);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/lost-commits-${fx.reset3.tip.slice(0, 7)}`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.reset3.tip);
    assert.equal(result.target, fx.reset3.tip);
    assert.equal(result.id, grave.id);
    assert.equal(countObjects(fx.dir), objectsBefore);
  });
});

test('the id of the force-pushed remote grave from scan --remotes can be revived', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.key === fx.remote.lost);
    assert.ok(grave, 'the remote grave is listed with remotes on');
    const plain = await scan(fx.dir, { now: NOW, warn: () => {} });
    assert.equal(plain.some((g) => g.key === fx.remote.lost), false);
    const result = await reviveChecked(fx, grave);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.remote.lost);
  });
});

test('the deleted feature branch is revived at its old tip', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'deleted-branch' && g.key === fx.deleted.tip);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/deleted-branch-${fx.deleted.tip.slice(0, 7)}`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.deleted.tip);
    assert.equal(git(fx.dir, 'rev-list', '--count', `${fx.deleted.tip}^{commit}`, '^main').trim(), '2');
  });
});

test('a ward grave is revived at the ward commit', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'ward-snapshot' && g.key === fx.ward.sha);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/ward-snapshot-${fx.ward.sha.slice(0, 7)}`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim(), fx.ward.sha);
    assert.equal(git(fx.dir, 'rev-parse', `refs/graveyard/ward/${fx.ward.name}`).trim(), fx.ward.sha);
  });
});

test('a pruned target gives Pruned, exit 1 and no branch', async () => {
  const dir = makeRepo();
  try {
    const gone = 'deadbee'.padEnd(40, '1');
    const grave = { ...fake('lost-commits', gone, 'gone'), commits: [{ sha: gone }] };
    const before = git(dir, 'for-each-ref');
    await assert.rejects(() => revive(dir, grave.id, { scan: async () => [grave] }), (e) => e.name === 'Pruned'
      && e.message === `cannot revive ${grave.id}: object deadbee was pruned by git. Nothing was created.`);
    assert.equal(git(dir, 'for-each-ref'), before);
    assert.ok(new Pruned('c:x', 'abcdef0') instanceof ReviveError);
  } finally { removeDir(dir); }
});

test('the stash branch tip is the recovery commit and holds the untracked file', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'dropped-stash' && g.key === fx.stash.sha);
    const result = await reviveChecked(fx, grave);
    assert.equal(result.branch, `graveyard/dropped-stash-${fx.stash.sha.slice(0, 7)}`);
    const tip = git(fx.dir, 'rev-parse', `refs/heads/${result.branch}`).trim();
    assert.equal(tip, result.target);
    assert.notEqual(tip, fx.stash.sha);
    const parent = git(fx.dir, 'rev-parse', `${fx.stash.sha}^1`).trim();
    const changes = git(fx.dir, 'diff-tree', '-r', '--name-status', parent, tip).trim().split('\n').sort();
    assert.deepEqual(changes, ['A\tnotes/refund-ideas.md', 'M\tsrc/cart.js']);
    assert.match(git(fx.dir, 'log', '-1', '--format=%B', tip), new RegExp(`Graveyard-Revived: ${fx.stash.sha}`));
  });
});

test('the ghost branch holds recovered/<sha7>/<guessed path>, and blob.txt when there is no guess', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.kind === 'ghost-file' && g.key === fx.ghost.blob);
    const result = await reviveChecked(fx, grave);
    const sha7 = fx.ghost.blob.slice(0, 7);
    const path = grave.guess ? `recovered/${sha7}/${grave.guess.path}` : `recovered/${sha7}/blob.txt`;
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${result.branch}:${path}`).trim(), fx.ghost.blob);
    assert.equal(result.path, path);
    assert.equal(existsSync(join(fx.dir, 'recovered')), false);
    const head = git(fx.dir, 'rev-parse', 'HEAD').trim();
    assert.equal(git(fx.dir, 'diff-tree', '-r', '--name-status', head, result.target).trim(), `A\t${path}`);
  });
  const dir = makeRepo();
  try {
    const blob = git(dir, 'hash-object', '-w', '--stdin', { input: 'orphan\n' }).trim();
    const grave = { ...fake('ghost-file', blob, 'Staged file, owner unknown'), id: `g:${blob.slice(0, 7)}`, guess: null };
    const result = await revive(dir, grave.id, { scan: async () => [grave] });
    assert.equal(result.path, `recovered/${blob.slice(0, 7)}/blob.txt`);
    assert.equal(git(dir, 'show', `${result.branch}:recovered/${blob.slice(0, 7)}/blob.txt`), 'orphan\n');
  } finally { removeDir(dir); }
});

test('the result carries the commit count, the base of the range and the unborn flag', async () => {
  await withDisasters(async (fx, graves) => {
    const reset3 = await reviveChecked(fx, graves.find((g) => g.key === fx.reset3.tip));
    assert.equal(reset3.commitCount, 3);
    const oldest = fx.reset3.commits.at(-1);
    assert.equal(reset3.base, git(fx.dir, 'rev-parse', `${oldest}^`).trim());
    assert.equal(reset3.unborn, false);
    const one = await reviveChecked(fx, graves.find((g) => g.key === fx.refactor.tip));
    assert.equal(one.commitCount, 1);
    const stash = await reviveChecked(fx, graves.find((g) => g.key === fx.stash.sha));
    assert.equal(stash.commitCount, 1);
    assert.equal(stash.base, null);
  });
});

test('[R4.1] a stash revived twice gets graveyard/dropped-stash-<sha7> then -2, the first branch unchanged', async () => {
  await withDisasters(async (fx, graves) => {
    const stash = graves.find((g) => g.key === fx.stash.sha);
    const first = await reviveChecked(fx, stash);
    const second = await reviveChecked(fx, stash);
    const base = `graveyard/dropped-stash-${fx.stash.sha.slice(0, 7)}`;
    assert.equal(first.branch, base);
    assert.equal(second.branch, `${base}-2`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${base}`).trim(), first.target);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${base}-2`).trim(), second.target);
    assert.match(git(fx.dir, 'log', '-1', '--format=%B', second.target), new RegExp(`Graveyard-Revived: ${fx.stash.sha}`));
  });
});

test('[R4.6] a lost commits grave revived twice fails the second time because it is gone from scan', async () => {
  await withDisasters(async (fx, graves) => {
    const grave = graves.find((g) => g.key === fx.reset3.tip);
    await reviveChecked(fx, grave);
    await assert.rejects(() => revive(fx.dir, grave.id, { now: NOW, warn: () => {} }), { name: 'UsageError' });
  });
});
