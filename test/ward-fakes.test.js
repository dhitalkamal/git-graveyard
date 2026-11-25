import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { makeArgvProgram, makeSlowProgram } from './fixtures/ward-fakes.js';
import { removeDir } from './fixtures/repo.js';

test('the fake git prints its arguments NUL separated and exits with the code it was given', () => {
  const fake = makeArgvProgram('git');
  try {
    const args = ['a b', '', '-x', "it's", 'line\nbreak'];
    const r = spawnSync(fake.path, args, { env: { ...process.env, ...fake.env, FAKE_EXIT: '7' } });
    assert.equal(r.status, 7);
    assert.deepEqual(fake.calls(), [args]);
  } finally { removeDir(fake.dir); }
});

test('the fake program records its environment and stdin', () => {
  const fake = makeArgvProgram('git');
  try {
    const r = spawnSync(fake.path, ['x'], { env: { ...process.env, ...fake.env, MARK: 'm1' }, input: 'hello' });
    assert.equal(r.status, 0);
    assert.equal(fake.envs()[0].MARK, 'm1');
    assert.equal(fake.stdin(), 'hello');
  } finally { removeDir(fake.dir); }
});

test('the slow program waits until it is killed', () => {
  const slow = makeSlowProgram('git');
  try {
    const r = spawnSync(slow.path, [], { timeout: 300, killSignal: 'SIGKILL' });
    assert.equal(r.signal, 'SIGKILL');
  } finally { removeDir(slow.dir); }
});
