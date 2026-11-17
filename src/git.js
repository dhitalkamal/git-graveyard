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
    child.on('error', reject);
    child.on('close', (code) => {
      const stdout = Buffer.concat(out);
      if (code !== 0) {
        reject(new Error(`git ${args[0]} failed: ${Buffer.concat(err).toString()}`));
        return;
      }
      resolve(encoding === 'buffer' ? stdout : stdout.toString(encoding));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}
