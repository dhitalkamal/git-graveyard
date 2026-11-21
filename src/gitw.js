import { spawn } from 'node:child_process';
import { GIT_FLAGS, FIXED_ENV, GitMissing, failureOf } from './git.js';

export class GitRefused extends Error {
  constructor(args) {
    super(`git ${args.join(' ')} is not allowed in revive. Only the five write commands of the design may run.`);
    this.name = 'GitRefused';
  }
}

const ALLOWED = new Set(['read-tree', 'update-index', 'write-tree', 'commit-tree', 'update-ref']);

export function checkWrite(args) {
  if (!ALLOWED.has(args[0])) throw new GitRefused(args);
}

function spawnWrite(args, { cwd, env }) {
  return spawn('git', [...GIT_FLAGS, ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
}

export function openWriter({ repo, baseEnv = process.env }) {
  async function run(args, { input } = {}) {
    checkWrite(args);
    const env = { ...baseEnv, ...FIXED_ENV };
    return new Promise((resolve, reject) => {
      const child = spawnWrite(args, { cwd: repo.top ?? repo.dir, env });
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
        if (failed) return;
        if (code !== 0) reject(failureOf(args, code, Buffer.concat(err).toString(), repo.dir));
        else resolve(Buffer.concat(out).toString('utf8'));
      });
      child.stdin.on('error', () => {});
      child.stdin.end(input ?? '');
    });
  }
  return { run };
}
