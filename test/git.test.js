import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '../src/git.js';
import { makeDir, removeDir } from './fixtures/repo.js';

function fakeGit(body) {
  const dir = makeDir('graveyard-fakegit-');
  const file = join(dir, 'git');
  writeFileSync(file, `#!${process.execPath}\n${body}\n`);
  chmodSync(file, 0o755);
  return dir;
}

const ECHO = `
const keys = ['GIT_OPTIONAL_LOCKS', 'LC_ALL', 'GIT_TERMINAL_PROMPT', 'GIT_PAGER',
  'GIT_NO_REPLACE_OBJECTS'];
const env = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
process.stdout.write(JSON.stringify({ argv: process.argv.slice(2), env }));
`;

test('runs git with GIT_OPTIONAL_LOCKS=0 and the fixed -c flags', async () => {
  const dir = fakeGit(ECHO);
  try {
    const out = await git(['rev-parse', '--git-dir'], { cwd: dir, baseEnv: { PATH: dir } });
    const { argv, env } = JSON.parse(out);
    assert.deepEqual(argv, [
      '-c', 'color.ui=never', '-c', 'diff.noprefix=false', '-c', 'diff.relative=false',
      'rev-parse', '--git-dir',
    ]);
    assert.deepEqual(env, {
      GIT_OPTIONAL_LOCKS: '0',
      LC_ALL: 'C',
      GIT_TERMINAL_PROMPT: '0',
      GIT_PAGER: 'cat',
      GIT_NO_REPLACE_OBJECTS: '1',
    });
  } finally {
    removeDir(dir);
  }
});

test('passes arguments through without a shell', async () => {
  const dir = fakeGit(ECHO);
  try {
    const tricky = 'a b; rm -rf / $(x) `y`';
    const out = await git(['log', tricky], { cwd: dir, baseEnv: { PATH: dir } });
    assert.equal(JSON.parse(out).argv.at(-1), tricky);
  } finally {
    removeDir(dir);
  }
});

test('writes input to stdin and can return a buffer', async () => {
  const dir = fakeGit("process.stdin.pipe(process.stdout);");
  try {
    const out = await git(['hash-object', '--stdin'], {
      cwd: dir, baseEnv: { PATH: dir }, input: 'abc', encoding: 'buffer',
    });
    assert.ok(Buffer.isBuffer(out));
    assert.equal(out.toString(), 'abc');
  } finally {
    removeDir(dir);
  }
});
