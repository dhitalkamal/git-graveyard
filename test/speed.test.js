import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/scan.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

const ENTRIES = 5000;
const COMMITS = 100;

// a chain of commits through one fast-import, then one update-ref process
// making ENTRIES reflog entries on refs/heads/busy, each in its own transaction
function buildBusyRepo() {
  const dir = makeRepo();
  const stream = [];
  for (let i = 1; i <= COMMITS; i++) {
    stream.push('commit refs/tmp/seed', `mark :${i}`, `committer Grave Digger <digger@example.com> ${1700000000 + i} +0000`,
      `data ${`c${i}`.length}`, `c${i}`);
    if (i > 1) stream.push(`from :${i - 1}`);
    stream.push('M 100644 inline a.txt', `data ${`v${i}`.length}`, `v${i}`, '');
  }
  git(dir, 'fast-import', '--quiet', { input: `${stream.join('\n')}\n` });
  const shas = git(dir, 'rev-list', '--reverse', 'refs/tmp/seed').trim().split('\n');
  git(dir, 'update-ref', '-d', 'refs/tmp/seed');
  const cmds = [];
  for (let n = 0; n < ENTRIES; n++) cmds.push('start', `update refs/heads/busy ${shas[n % COMMITS]}`, 'prepare', 'commit');
  cmds.push('start', `update refs/heads/busy ${shas[0]}`, 'prepare', 'commit');
  git(dir, 'update-ref', '-m', 'busy: move', '--stdin', { input: `${cmds.join('\n')}\n` });
  return dir;
}

test('5000 reflog entries scan with --no-ghosts in under 5 seconds', async () => {
  const dir = buildBusyRepo();
  try {
    const entries = git(dir, 'reflog', 'show', '--format=%H', 'refs/heads/busy').trim().split('\n').length;
    assert.ok(entries >= ENTRIES, `only ${entries} reflog entries`);
    const started = Date.now();
    const graves = await scan(dir, { ghosts: false });
    const took = Date.now() - started;
    assert.ok(graves.length >= 1, 'the busy branch left lost commits');
    assert.ok(took < 5000, `scan took ${took} ms`);
  } finally {
    removeDir(dir);
  }
});
