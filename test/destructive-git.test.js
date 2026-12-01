
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { parseCall } from '../src/git-call.js';
import { classify } from '../src/destructive.js';
import { makeRepo, removeDir } from './fixtures/repo.js';

// accepted means git did not reject the option as unknown or ambiguous (exit 129)
function shortestAccepted(dir, sub, name) {
  for (let n = 1; n <= name.length; n++) {
    const flag = `--${name.slice(0, n)}`;
    const r = spawnSync('git', [sub, flag], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' } });
    if (r.status !== 129) return flag;
  }
  return null;
}

test('the shortest prefix of each destructive option that git accepts is yes', () => {
  const dir = makeRepo();
  try {
    for (const [sub, name] of [['reset', 'hard'], ['reset', 'merge'], ['reset', 'keep'], ['clean', 'force'], ['gc', 'prune']]) {
      const flag = shortestAccepted(dir, sub, name);
      assert.ok(flag, `${sub} --${name}: git accepted no prefix`);
      assert.equal(classify(parseCall([sub, flag])).answer, 'yes', `${sub} ${flag}`);
    }
  } finally { removeDir(dir); }
});
