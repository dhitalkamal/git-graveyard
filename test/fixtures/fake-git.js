import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeDir } from './repo.js';

// a git on PATH that only logs argv and a few env values, one record per call
export function makeFakeGit() {
  const dir = makeDir('graveyard-fake-git-');
  const log = join(dir, 'calls.log');
  const script = '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$FAKE_GIT_LOG"\n'
    + 'printf \'index=%s\\n\' "${GIT_INDEX_FILE-unset}" >> "$FAKE_GIT_LOG"\n'
    + 'printf \'author=%s\\n\' "${GIT_AUTHOR_NAME-unset}" >> "$FAKE_GIT_LOG"\n';
  writeFileSync(join(dir, 'git'), script);
  chmodSync(join(dir, 'git'), 0o755);
  const baseEnv = { ...process.env, PATH: `${dir}:${process.env.PATH}`, FAKE_GIT_LOG: log };
  return {
    dir,
    baseEnv,
    calls: () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l && !/^(index|author)=/.test(l) && !/ var GIT_/.test(l)) : []),
    raw: () => (existsSync(log) ? readFileSync(log, 'utf8') : ''),
  };
}
