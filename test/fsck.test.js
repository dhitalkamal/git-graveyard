import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseFsck, listUnreachable } from '../src/fsck.js';
import { openRepo } from '../src/repo.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

const hex = fc.stringMatching(/^[0-9a-f]{40}$/);
const kind = fc.constantFrom('commit', 'tree', 'blob', 'tag');
const noise = fc.string({ maxLength: 30 }).filter((s) => !s.startsWith('unreachable ') && !s.includes('\n'));

test('property: parse round trip, unknown lines ignored', () => {
  fc.assert(
    fc.property(fc.array(fc.tuple(kind, hex)), fc.array(noise), (objs, junk) => {
      const lines = objs.map(([k, s]) => `unreachable ${k} ${s}`);
      const mixed = [...lines];
      junk.forEach((j, i) => mixed.splice(i % (mixed.length + 1), 0, j));
      const parsed = parseFsck(mixed.join('\n'));
      for (const k of ['commit', 'tree', 'blob', 'tag']) {
        assert.deepEqual(parsed[k], objs.filter(([x]) => x === k).map(([, s]) => s));
      }
    }),
  );
});

test('lists a blob that was staged and then dropped', async () => {
  const repo = makeRepo();
  try {
    const sha = git(repo, 'hash-object', '-w', '--stdin', { input: 'lost text\n' }).trim();
    const found = await listUnreachable(await openRepo(repo));
    assert.deepEqual(found.blob, [sha]);
  } finally {
    removeDir(repo);
  }
});
