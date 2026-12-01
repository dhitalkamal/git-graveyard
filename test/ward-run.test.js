import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCommand } from '../src/ward-run.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { makeArgvProgram } from './fixtures/ward-fakes.js';
import { makeDir, makeRepo, removeDir } from './fixtures/repo.js';

const sink = () => { const t = { text: '' }; return { write: (s) => { t.text += s; }, t }; };

test('[R7.5] the command gets the same words, environment, cwd and stdio; its exit code and a signal (128 plus the number) come back', async () => {
  const w = makeWardEnv();
  const fake = makeArgvProgram('tool');
  const dir = makeDir('graveyard-cwd-');
  try {
    const pwdFile = join(dir, 'pwd.txt');
    writeFileSync(join(fake.dir, 'pwd-tool'), '#!/bin/sh\npwd -P > "$PWD_FILE"\nexit 0\n');
    chmodSync(join(fake.dir, 'pwd-tool'), 0o755);
    const env = { ...w.env, ...fake.env, FAKE_EXIT: '7', FAKE_NO_STDIN: '1', MARK: 'kept', PWD_FILE: pwdFile };
    const words = [fake.path, 'a b', '', '$X', '*', '--', '-x'];
    assert.equal(await runCommand(words, { cwd: dir, env, err: sink() }), 7);
    assert.deepEqual(fake.calls(), [words.slice(1)]);
    assert.equal(fake.envs()[0].MARK, 'kept');
    assert.equal(await runCommand([join(fake.dir, 'pwd-tool')], { cwd: dir, env, err: sink() }), 0);
    assert.match(readFileSync(pwdFile, 'utf8'), new RegExp(`${dir.split('/').pop()}\\n$`));
    assert.equal(await runCommand(['/bin/sh', '-c', 'kill -TERM $$'], { cwd: dir, env, err: sink() }), 143);
    assert.equal(await runCommand(['/bin/sh', '-c', 'kill -HUP $$'], { cwd: dir, env, err: sink() }), 129);
  } finally { removeDir(fake.dir); removeDir(dir); w.cleanup(); }
});
