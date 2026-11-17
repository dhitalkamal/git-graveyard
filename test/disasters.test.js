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
