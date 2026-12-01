import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDisasters, DAY } from './fixtures/disasters.js';
import { removeDir, git } from './fixtures/repo.js';

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0);

test('commits as Grave Digger and the reset entry is later than the commit dates', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const idents = git(fx.dir, 'log', '-g', '--all', '--format=%an <%ae>|%cn <%ce>|%gn <%ge>')
      .trim().split('\n');
    assert.ok(idents.length > 0);
    for (const line of idents) {
      assert.equal(line, 'Grave Digger <digger@example.com>|'.repeat(2) + 'Grave Digger <digger@example.com>');
    }
    const { reset3 } = fx;
    assert.equal(reset3.commits.length, 3);
    assert.equal(reset3.killedAt, NOW - 27 * DAY);
    for (const sha of reset3.commits) {
      const date = Number(git(fx.dir, 'log', '-1', '--format=%ct', sha).trim()) * 1000;
      assert.ok(date < reset3.killedAt, 'commit date is before the reset');
    }
    const entries = git(fx.dir, 'log', '-g', '--date=unix', '--format=%gD|%gs', 'refs/heads/main').trim().split('\n');
    assert.ok(entries.includes(`refs/heads/main@{${(NOW - 27 * DAY) / 1000}}|reset: moving to HEAD~3`));
  } finally {
    removeDir(fx.dir);
  }
});

test('the user config is not read', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const out = git(fx.dir, 'config', '--show-origin', '--get-all', 'user.name').trim();
    assert.match(out, /^file:\.git\/config\s+Grave Digger$/);
    assert.equal(git(fx.dir, 'config', '--get', 'gc.auto').trim(), '0');
  } finally {
    removeDir(fx.dir);
  }
});

test('run-snapshot.js prints the sha and the id as JSON for a temp repo with GRAVEYARD_NOW set', async () => {
  const { spawnSync } = await import('node:child_process');
  const { writeFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { makeWardEnv } = await import('./fixtures/ward-env.js');
  const { makeRepo } = await import('./fixtures/repo.js');
  const script = fileURLToPath(new URL('./fixtures/run-snapshot.js', import.meta.url));
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000' });
  const dir = makeRepo();
  try {
    writeFileSync(`${dir}/wip-notes.txt`, 'half-written idea\n');
    const r = spawnSync(process.execPath, [script, dir, 'git reset --hard HEAD~1'], { env: w.env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.match(out.sha, /^[0-9a-f]{40}$/);
    assert.equal(out.id, '20260921T141320');
    assert.equal(git(dir, 'show', `${out.sha}:wip-notes.txt`), 'half-written idea\n');
    w.assertHomeEmpty();
  } finally { removeDir(dir); w.cleanup(); }
});

test('fx.ward.name looks like YYYYMMDDTHHMMSS, its commit message is ward: git reset --hard HEAD~1 then on branch main, and its committer date is fx.ward.at', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    assert.match(fx.ward.name, /^\d{8}T\d{6}$/);
    assert.equal(fx.ward.name, '20261116T100000');
    assert.equal(git(fx.dir, 'log', '-1', '--format=%B', fx.ward.sha), 'ward: git reset --hard HEAD~1\n\non branch main\n\n');
    assert.equal(git(fx.dir, 'rev-parse', `refs/graveyard/ward/${fx.ward.name}`).trim(), fx.ward.sha);
    assert.equal(Number(git(fx.dir, 'log', '-1', '--format=%ct', fx.ward.sha).trim()) * 1000, fx.ward.at);
    assert.equal(fx.ward.at, NOW - 2 * 60 * 60 * 1000);
    assert.equal(git(fx.dir, 'show', `${fx.ward.sha}:wip-notes.txt`), 'half-written idea\n');
  } finally {
    removeDir(fx.dir);
  }
});
