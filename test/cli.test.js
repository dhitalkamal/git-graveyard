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
