import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { scan } from '../src/scan.js';
import { pickNewest, MAX_BYTES } from '../src/ghosts.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

const store = (repo, input) => git(repo, 'hash-object', '-w', '--stdin', { input }).trim();

test('a blob with a NUL byte is skipped', async () => {
  const repo = makeRepo();
  try {
    const binary = store(repo, Buffer.from('text\0more'));
    const big = store(repo, 'x\n'.repeat(MAX_BYTES / 2 + 1));
    const kept = store(repo, 'a\nplain ghost\n');
    const ghosts = (await scan(repo)).filter((g) => g.kind === 'ghost-file').map((g) => g.key);
    assert.deepEqual(ghosts, [kept]);
    assert.ok(!ghosts.includes(binary) && !ghosts.includes(big));
  } finally {
    removeDir(repo);
  }
});

test('a ghost with no 40 percent match is kept as owner unknown', async () => {
  const repo = makeRepo();
  try {
    const sha = store(repo, 'nothing like a.txt\nat all\n');
    const [g] = (await scan(repo)).filter((x) => x.kind === 'ghost-file');
    assert.equal(g.key, sha);
    assert.equal(g.guess, null);
    assert.equal(g.headline, 'Staged file, owner unknown');
  } finally {
    removeDir(repo);
  }
});

test('property: pickNewest keeps the newest, packed last, at most the limit', () => {
  fc.assert(
    fc.property(fc.array(fc.option(fc.nat(), { nil: null }), { maxLength: 40 }), fc.integer({ min: 1, max: 20 }), (times, max) => {
      const shas = times.map((_, i) => `s${i}`);
      const picked = pickNewest(shas, (s) => times[Number(s.slice(1))], max);
      assert.equal(picked.length, Math.min(max, shas.length));
      const t = picked.map((p) => p.mtime ?? -Infinity);
      for (let i = 1; i < t.length; i++) assert.ok(t[i - 1] >= t[i]);
      const dropped = shas.filter((s) => !picked.some((p) => p.sha === s)).map((s) => times[Number(s.slice(1))] ?? -Infinity);
      for (const d of dropped) assert.ok(d <= t.at(-1));
    }),
  );
});
