import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { openRepo } from '../src/repo.js';
import { openBatch } from '../src/batch.js';
import { emptyTreeId } from '../src/changes.js';
import { scan } from '../src/scan.js';
import { graveDiffs, fullDiff, splitDiff } from '../src/diffs.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let graves;
before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW });
});
after(() => removeDir(fx.dir));

test('graveDiffs returns path, added, removed, binary and diff per file', async () => {
  const repo = await openRepo(fx.dir);
  const cat = openBatch(repo.dir);
  try {
    const grave = graves.find((g) => g.key === fx.reset3.tip);
    const files = await graveDiffs(repo, cat, grave, await emptyTreeId(repo));
    const log = files.find((f) => f.path === 'src/log.js');
    assert.ok(log, 'src/log.js is listed');
    assert.equal(log.binary, false);
    assert.ok(log.added > 0 && log.removed >= 0);
    assert.match(log.diff, /^diff --git a\/src\/log\.js b\/src\/log\.js$/m);
    assert.equal(files.map((f) => f.diff).join(''), await fullDiff(repo, cat, grave, await emptyTreeId(repo)));
  } finally {
    await cat.close();
  }
});

test('splitDiff marks a binary file and counts lines', () => {
  const text = 'diff --git a/x.bin b/x.bin\nnew file mode 100644\nBinary files /dev/null and b/x.bin differ\n'
    + 'diff --git a/a b b/a b\n--- a/a b\n+++ b/a b\n@@ -1,2 +1,2 @@\n-one\n+two\n same\n';
  const [bin, txt] = splitDiff(text);
  assert.deepEqual([bin.path, bin.binary, bin.added, bin.removed], ['x.bin', true, 0, 0]);
  assert.deepEqual([txt.path, txt.binary, txt.added, txt.removed], ['a b', false, 1, 1]);
});

test('property: the pieces join back to the text', () => {
  const body = fc.array(fc.constantFrom('+a\n', '-b\n', ' c\n'), { maxLength: 8 }).map((l) => l.join(''));
  const file = fc.tuple(fc.stringMatching(/^[a-z]{1,6}$/), body)
    .map(([n, b]) => `diff --git a/${n} b/${n}\n--- a/${n}\n+++ b/${n}\n@@ -1 +1 @@\n${b}`);
  fc.assert(fc.property(fc.array(file, { maxLength: 5 }), (fs) => {
    const text = fs.join('');
    assert.equal(splitDiff(text).map((f) => f.diff).join(''), text);
  }));
});
