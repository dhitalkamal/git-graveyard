import { spawn } from 'node:child_process';

export const GIT_FLAGS = [
  '-c', 'color.ui=never', '-c', 'diff.noprefix=false', '-c', 'diff.relative=false',
];

export const FIXED_ENV = {
  LC_ALL: 'C',
  GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0',
  GIT_PAGER: 'cat',
  GIT_NO_REPLACE_OBJECTS: '1',
};

export class GitMissing extends Error {
  constructor() {
    super('git not found on PATH. Install git and try again.');
    this.name = 'GitMissing';
  }
}

export class NotARepo extends Error {
  constructor(dir) {
    super(`not a git repository: ${dir}. Run graveyard from inside a repo.`);
    this.name = 'NotARepo';
    this.dir = dir;
  }
}

export class GitFailed extends Error {
  constructor(sub, stderr) {
    const first = String(stderr).split('\n').find((l) => l.trim()) ?? 'no error output';
    super(`git ${sub} failed: ${first.trim()}. Run git fsck to check the repo.`);
    this.name = 'GitFailed';
    this.sub = sub;
  }
}

export function failureOf(args, code, stderr, cwd) {
  if (code === 128 && /not a git repository/i.test(stderr)) return new NotARepo(cwd);
  return new GitFailed(args[0], stderr);
}

export function gitEnv(baseEnv = process.env) {
  return { ...baseEnv, ...FIXED_ENV };
}

export function gitArgs(args) {
  return [...GIT_FLAGS, ...args];
}

export function spawnGit(args, { cwd, baseEnv } = {}) {
  return spawn('git', gitArgs(args), { cwd, env: gitEnv(baseEnv), stdio: ['pipe', 'pipe', 'pipe'] });
}

export function git(args, { cwd, baseEnv, input, encoding = 'utf8' } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawnGit(args, { cwd, baseEnv });
    const out = [];
    const err = [];
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    let failed = false;
    child.on('error', (e) => {
      failed = true;
      reject(e.code === 'ENOENT' ? new GitMissing() : e);
    });
    child.on('close', (code) => {
      if (failed) return;
      const stdout = Buffer.concat(out);
      if (code !== 0) {
        reject(failureOf(args, code, Buffer.concat(err).toString(), cwd));
        return;
      }
      resolve(encoding === 'buffer' ? stdout : stdout.toString(encoding));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}
