import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { FIXED_ENV, GitMissing, GIT_FLAGS } from './git.js';
import { NoDirectory } from './ward-errors.js';

// the environment of the ward's own git calls; only they carry GRAVEYARD_SHIM_ACTIVE
export function wardEnv(base, extra = {}) {
  const env = { ...base, ...FIXED_ENV, ...extra, GRAVEYARD_SHIM_ACTIVE: '1' };
  if (!('GIT_INDEX_FILE' in extra)) delete env.GIT_INDEX_FILE;
  return env;
}

// the real git: GRAVEYARD_REAL_GIT when set, else git on PATH
export function execGit(args, { cwd, env, input, signal, flags = GIT_FLAGS }) {
  return new Promise((resolve, reject) => {
    if (cwd && !existsSync(cwd)) { reject(new NoDirectory(cwd)); return; }
    const program = env.GRAVEYARD_REAL_GIT || 'git';
    const child = spawn(program, [...flags, ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], signal });
    const out = [];
    const err = [];
    let failed = false;
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.on('error', (e) => {
      failed = true;
      reject(e.code === 'ENOENT' ? new GitMissing() : e);
    });
    child.on('close', (code) => {
      if (!failed) resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}
