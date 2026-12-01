import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSandbox, MARKER, SandboxRefused } from '../scripts/sandbox.js';
import { scan } from '../src/scan.js';
import { makeDir, removeDir } from './fixtures/repo.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts', 'sandbox.js');
const NOW = Date.UTC(2026, 10, 16, 12);

test('refuses a non-empty folder without the marker', async () => {
  const dir = makeDir('graveyard-sb-');
  try {
    writeFileSync(join(dir, 'precious.txt'), 'mine\n');
    await assert.rejects(buildSandbox(dir, { now: NOW }), (e) => e instanceof SandboxRefused
      && e.message.includes(dir) && /no \.graveyard-sandbox marker\. Empty it or pick another folder\./.test(e.message));
    assert.deepEqual(readdirSync(dir), ['precious.txt']);
    const r = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no \.graveyard-sandbox marker/);
    assert.deepEqual(readdirSync(dir), ['precious.txt']);
  } finally {
    removeDir(dir);
  }
});

test('refuses any path inside this repo', async () => {
  for (const dir of [root, join(root, 'sandbox-here'), join(root, 'test', 'deeper')]) {
    await assert.rejects(buildSandbox(dir, { now: NOW }), (e) => e instanceof SandboxRefused && /inside this repo/.test(e.message), dir);
  }
  assert.ok(!existsSync(join(root, 'sandbox-here')));
});

test('builds into an empty folder, writes the marker and the fixture graves', async () => {
  const dir = makeDir('graveyard-sb-');
  try {
    const info = await buildSandbox(dir, { now: NOW });
    assert.equal(info.dir, dir);
    assert.ok(existsSync(join(dir, MARKER)));
    const kinds = new Set((await scan(dir, { now: NOW })).map((g) => g.kind));
    assert.deepEqual([...kinds].sort(), ['deleted-branch', 'dropped-stash', 'ghost-file', 'lost-commits', 'ward-snapshot']);
    assert.match(info.next, /^cd .+ && node .+bin\/graveyard\.js$/);
  } finally {
    removeDir(dir);
  }
});

test('rebuilds a folder that has the marker and replaces what is inside', async () => {
  const dir = makeDir('graveyard-sb-');
  try {
    await buildSandbox(dir, { now: NOW });
    writeFileSync(join(dir, 'stale.txt'), 'old\n');
    mkdirSync(join(dir, 'stale-dir'));
    await buildSandbox(dir, { now: NOW });
    assert.ok(!existsSync(join(dir, 'stale.txt')) && !existsSync(join(dir, 'stale-dir')));
    assert.ok(existsSync(join(dir, MARKER)));
    assert.ok((await scan(dir, { now: NOW })).length >= 5);
  } finally {
    removeDir(dir);
  }
});

test('the script prints the path and the next command and exits 0', () => {
  const dir = makeDir('graveyard-sb-');
  try {
    const r = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, new RegExp(`sandbox ready: ${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    assert.match(r.stdout, /next: cd .+ && node .+bin\/graveyard\.js\n$/);
    assert.doesNotMatch(r.stdout, /[^\x20-\x7e\n]/);
  } finally {
    removeDir(dir);
  }
});

test('the sandbox run lists the ward as w:<name> and git show <sha>:wip-notes.txt prints the saved text', async () => {
  const dir = makeDir('graveyard-sb-');
  try {
    await buildSandbox(dir, { now: NOW });
    const ward = (await scan(dir, { now: NOW })).find((g) => g.kind === 'ward-snapshot');
    assert.match(ward.id, /^w:\d{8}T\d{6}$/);
    const ref = `refs/graveyard/ward/${ward.id.slice(2)}`;
    const sha = spawnSync('git', ['rev-parse', ref], { cwd: dir, encoding: 'utf8' }).stdout.trim();
    const shown = spawnSync('git', ['show', `${sha}:wip-notes.txt`], { cwd: dir, encoding: 'utf8' });
    assert.equal(shown.stdout, 'half-written idea\n');
    const listed = spawnSync(process.execPath, [join(root, 'bin', 'graveyard.js'), '--all'], { cwd: dir, encoding: 'utf8' });
    assert.match(listed.stdout, new RegExp(ward.id));
  } finally {
    removeDir(dir);
  }
});
