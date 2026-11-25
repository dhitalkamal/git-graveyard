import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeDir } from './repo.js';

const RS = '\x1e';

function put(dir, name, text) {
  const path = join(dir, name);
  writeFileSync(path, text);
  chmodSync(path, 0o755);
  return path;
}

// a program that records argv, env and stdin of every call, then exits with FAKE_EXIT
export function makeArgvProgram(name = 'git') {
  const dir = makeDir('graveyard-fake-');
  const logs = { argv: join(dir, 'argv.log'), env: join(dir, 'env.log'), stdin: join(dir, 'stdin.log') };
  const script = [
    '#!/bin/sh',
    '{ for a in "$@"; do printf \'%s\\0\' "$a"; done; printf \'\\036\'; } >> "$FAKE_ARGV_LOG"',
    '{ env -0; printf \'\\036\'; } >> "$FAKE_ENV_LOG"',
    'if [ -z "$FAKE_NO_STDIN" ]; then cat >> "$FAKE_STDIN_LOG"; fi',
    'exit "${FAKE_EXIT:-0}"',
    '',
  ].join('\n');
  const path = put(dir, name, script);
  const env = {
    PATH: `${dir}:${process.env.PATH}`, FAKE_ARGV_LOG: logs.argv, FAKE_ENV_LOG: logs.env, FAKE_STDIN_LOG: logs.stdin,
  };
  const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
  return {
    dir, path, env,
    calls: () => read(logs.argv).split(RS).filter((r) => r !== '').map((r) => r.split('\0').slice(0, -1)),
    envs: () => read(logs.env).split(RS).filter((r) => r !== '').map((r) => Object.fromEntries(
      r.split('\0').filter(Boolean).map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]))),
    stdin: () => read(logs.stdin),
  };
}

// a program that sleeps until it is killed
export function makeSlowProgram(name = 'git') {
  const dir = makeDir('graveyard-slow-');
  const path = put(dir, name, '#!/bin/sh\nexec sleep 30\n');
  return { dir, path, env: { PATH: `${dir}:${process.env.PATH}` } };
}
