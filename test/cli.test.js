import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

const root = new URL('..', import.meta.url);
const bin = fileURLToPath(new URL('bin/graveyard.js', root));
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));

test('--version prints the version from package.json', () => {
  const out = execFileSync(process.execPath, [bin, '--version'], { encoding: 'utf8' });
  assert.equal(out.trim(), pkg.version);
});

const NOW = Date.UTC(2026, 10, 16, 12);

function graveyard(cwd, args = []) {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const r = spawnSync(process.execPath, [bin, ...args], { cwd, env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('graveyard scan in the fixture prints the 3-commit grave', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    for (const args of [['scan'], []]) {
      const r = graveyard(fx.dir, args);
      assert.equal(r.code, 0, r.stderr);
      assert.match(r.stdout, new RegExp(`c:${fx.reset3.tip.slice(0, 7)}`));
      assert.match(r.stdout, /log failed payments/);
      assert.match(r.stdout, /3 commits/);
      assert.match(r.stdout, /reset: moving to HEAD~3/);
      assert.doesNotMatch(r.stdout, /[^\x20-\x7e\n]/);
    }
  } finally {
    removeDir(fx.dir);
  }
});

test('graveyard --remotes shows the force-pushed remote commit, plain scan does not', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const plain = graveyard(fx.dir, ['scan']);
    const withRemotes = graveyard(fx.dir, ['scan', '--remotes']);
    assert.equal(withRemotes.code, 0, withRemotes.stderr);
    assert.doesNotMatch(plain.stdout, /teammate: first try at search/);
    assert.match(withRemotes.stdout, /teammate: first try at search/);
    assert.match(withRemotes.stdout, /fetch: forced-update/);
  } finally {
    removeDir(fx.dir);
  }
});

test('--no-ghosts hides ghost graves', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    assert.match(graveyard(fx.dir, ['scan']).stdout, /\[ghost\]/);
    assert.doesNotMatch(graveyard(fx.dir, ['scan', '--no-ghosts']).stdout, /\[ghost\]/);
  } finally {
    removeDir(fx.dir);
  }
});

test('an unknown flag exits 1 and names it and the valid ones', () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const r = graveyard(fx.dir, ['scan', '--cwd-test']);
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /unknown option --cwd-test\. Valid: .*--remotes/);
  } finally {
    removeDir(fx.dir);
  }
});
