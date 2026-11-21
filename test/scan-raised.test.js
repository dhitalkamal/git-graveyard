import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { revive } from '../src/revive.js';
import { scan } from '../src/scan.js';
import { makeLoggingGit } from './fixtures/logging-git.js';
import { withDisasters, NOW } from './fixtures/revive-helpers.js';
import { git, removeDir } from './fixtures/repo.js';

const bin = fileURLToPath(new URL('../bin/graveyard.js', import.meta.url));

// a branch whose tip carries the trailer, built by hand like revive would
export function handBranch(dir, name, key) {
  const tree = git(dir, 'rev-parse', 'HEAD^{tree}').trim();
  const msg = `graveyard: revive by hand\n\nGraveyard-Revived: ${key}\n`;
  const sha = git(dir, 'commit-tree', tree, '-p', 'HEAD', '-F', '-', { input: msg }).trim();
  git(dir, 'update-ref', `refs/heads/${name}`, sha);
  return sha;
}

test('[R11.1] scan marks a stash raised when a graveyard branch tip carries its trailer, using one extra for-each-ref', async () => {
  await withDisasters(async (fx) => {
    const shim = makeLoggingGit();
    try {
      const plain = await scan(fx.dir, { now: NOW, remotes: true, warn: () => {}, baseEnv: shim.baseEnv });
      const callsBefore = shim.calls().filter((c) => c.sub === 'for-each-ref');
      assert.equal(callsBefore.length, 2, 'liveRefs and the graveyard namespace');
      assert.ok(callsBefore.some((c) => c.argv.includes('refs/heads/graveyard/')));
      assert.ok(plain.every((g) => g.raisedOn === null), 'every record has raisedOn');
      handBranch(fx.dir, 'graveyard/dropped-stash-by-hand', fx.stash.sha);
      const after = await scan(fx.dir, { now: NOW, remotes: true, warn: () => {} });
      assert.equal(after.find((g) => g.key === fx.stash.sha).raisedOn, 'graveyard/dropped-stash-by-hand');
      assert.equal(after.filter((g) => g.raisedOn).length, 1);
    } finally { removeDir(shim.dir); }
  });
});

const keysOf = (graves) => new Set(graves.map((g) => g.key));
const rescan = (fx) => scan(fx.dir, { now: NOW, remotes: true, warn: () => {} });

test('after revive the 3-commit grave and the deleted branch grave are not listed even with --all', async () => {
  await withDisasters(async (fx, graves) => {
    for (const key of [fx.reset3.tip, fx.deleted.tip]) {
      assert.ok(keysOf(graves).has(key));
      await revive(fx.dir, graves.find((g) => g.key === key).id, { now: NOW, warn: () => {} });
    }
    const after = await rescan(fx);
    assert.equal(keysOf(after).has(fx.reset3.tip), false);
    assert.equal(keysOf(after).has(fx.deleted.tip), false);
    const { stdout } = spawnSync(process.execPath, [bin, 'scan', '--all', '--remotes'], { cwd: fx.dir, encoding: 'utf8' });
    assert.doesNotMatch(stdout, new RegExp(`c:${fx.reset3.tip.slice(0, 7)}|c:${fx.deleted.tip.slice(0, 7)}`));
  });
});

test('after revive the ghost blob is reachable and is not listed', async () => {
  await withDisasters(async (fx, graves) => {
    const ghost = graves.find((g) => g.key === fx.ghost.blob);
    assert.ok(ghost);
    const result = await revive(fx.dir, ghost.id, { now: NOW, warn: () => {} });
    assert.equal(git(fx.dir, 'rev-parse', `${result.target}:${result.path}`).trim(), fx.ghost.blob);
    assert.equal(git(fx.dir, 'fsck', '--unreachable', '--no-reflogs').includes(fx.ghost.blob), false);
    assert.equal(keysOf(await rescan(fx)).has(fx.ghost.blob), false);
  });
});

const cli = (fx, ...args) => spawnSync(process.execPath, [bin, ...args], { cwd: fx.dir, encoding: 'utf8' });

test('a revived stash is hidden, listed with --all as raised on <branch>, revivable again, and listed as dying again after the branch is deleted', async () => {
  await withDisasters(async (fx, graves) => {
    const stash = graves.find((g) => g.key === fx.stash.sha);
    const first = await revive(fx.dir, stash.id, { now: NOW, warn: () => {} });
    assert.equal(first.branch, `graveyard/dropped-stash-${fx.stash.sha.slice(0, 7)}`);
    assert.doesNotMatch(cli(fx, 'scan').stdout, new RegExp(stash.id));
    const all = cli(fx, 'scan', '--all').stdout;
    assert.match(all, new RegExp(`${stash.id}[^\\n]*\\n[^\\n]*\\n[^\\n]*\\n[^\\n]*\\n    raised on ${first.branch}\\n`));
    const json = JSON.parse(cli(fx, 'scan', '--all', '--json').stdout).find((g) => g.id === stash.id);
    assert.equal(json.state, 'raised');
    assert.equal(json.raisedOn, first.branch);
    assert.doesNotMatch(cli(fx, 'scan', '--dying').stdout, new RegExp(stash.id));
    const second = await revive(fx.dir, stash.id, { now: NOW, warn: () => {} });
    assert.equal(second.branch, `${first.branch}-2`);
    assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${first.branch}`).trim(), first.target);
    git(fx.dir, 'branch', '-q', '-D', first.branch, second.branch);
    const back = cli(fx, 'scan').stdout;
    assert.match(back, new RegExp(stash.id));
    assert.doesNotMatch(back, /raised on/);
  });
});

test('a revived ward is hidden by its tip, and listed with --all as raised on <branch>', async () => {
  await withDisasters(async (fx, graves) => {
    const ward = graves.find((g) => g.key === fx.ward.sha);
    const result = await revive(fx.dir, ward.id, { now: NOW, warn: () => {} });
    assert.doesNotMatch(cli(fx, 'scan').stdout, new RegExp(ward.id));
    assert.match(cli(fx, 'scan', '--all').stdout, new RegExp(`${ward.id}[\\s\\S]*?raised on ${result.branch}\\n`));
    const again = await revive(fx.dir, ward.id, { now: NOW, warn: () => {} });
    assert.equal(again.branch, `${result.branch}-2`);
  });
});

test('after a commit on the revived branch the stash grave is listed again (known limit)', async () => {
  await withDisasters(async (fx, graves) => {
    const stash = graves.find((g) => g.key === fx.stash.sha);
    const result = await revive(fx.dir, stash.id, { now: NOW, warn: () => {} });
    const ref = `refs/heads/${result.branch}`;
    assert.equal(keysOf(await rescan(fx)).has(fx.stash.sha), true, 'raised graves stay in the scan result');
    assert.equal((await rescan(fx)).find((g) => g.key === fx.stash.sha).raisedOn, result.branch);
    const next = git(fx.dir, 'commit-tree', `${ref}^{tree}`, '-p', ref, '-m', 'work on top').trim();
    git(fx.dir, 'update-ref', ref, next);
    const again = (await rescan(fx)).find((g) => g.key === fx.stash.sha);
    assert.equal(again.raisedOn, null);
    assert.match(cli(fx, 'scan').stdout, new RegExp(stash.id));
  });
});
