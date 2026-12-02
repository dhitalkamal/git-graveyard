import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { makeDir } from './repo.js';

// a git on PATH that logs each call (index, argv) and then runs the real git
export function makeLoggingGit() {
  const dir = makeDir('graveyard-log-git-');
  const log = join(dir, 'calls.log');
  const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  // one printf per call, so parallel calls append whole records
  const script = `#!/bin/sh\nu=$(printf '\\037')\nrec="\${GIT_INDEX_FILE-}$(printf '\\t')"\nfor a in "$@"; do rec="$rec$a$u"; done\nprintf '%s\\036' "$rec" >> "$LOGGING_GIT_LOG"\nexec ${real} "$@"\n`;
  writeFileSync(join(dir, 'git'), script);
  chmodSync(join(dir, 'git'), 0o755);
  const baseEnv = { ...process.env, PATH: `${dir}:${process.env.PATH}`, LOGGING_GIT_LOG: log };
  const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\x1e').filter(Boolean) : []).map((line) => {
    const cut = line.indexOf('\t');
    const index = line.slice(0, cut);
    const argv = line.slice(cut + 1).split('\x1f').slice(0, -1);
    let i = 0;
    while (argv[i] === '-c') i += 2;
    return { index, argv, sub: argv[i] };
  });
  return { dir, baseEnv, calls };
}
