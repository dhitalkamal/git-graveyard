import { execFileSync } from 'node:child_process';
import { devNull } from 'node:os';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, makeDir, makeRepo } from './repo.js';

export function unbornRepo() {
  const dir = makeDir('graveyard-unborn-');
  git(dir, 'init', '-q', '-b', 'main');
  return dir;
}

export function detachedRepo() {
  const dir = makeRepo();
  git(dir, 'checkout', '-q', '--detach');
  return dir;
}

export function bareRepo() {
  const dir = makeDir('graveyard-bare-');
  git(dir, 'init', '-q', '--bare', '-b', 'main');
  return dir;
}

// root holds both worktrees; remove root when done
export function linkedRepo() {
  const root = makeDir('graveyard-linked-');
  const dir = join(root, 'main');
  const linked = join(root, 'linked');
  git(root, 'init', '-q', '-b', 'main', dir);
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'first');
  git(dir, 'worktree', 'add', '-q', '--detach', linked);
  return { root, dir, linked };
}

// a repo with a commit whose git var fails; use baseEnv for every git call on it
export function noIdentityRepo() {
  const dir = makeRepo();
  const home = makeDir('graveyard-home-');
  git(dir, 'config', 'user.useConfigOnly', 'true');
  const baseEnv = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('GIT_')) baseEnv[k] = v;
  Object.assign(baseEnv, { HOME: home, XDG_CONFIG_HOME: home, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_SYSTEM: devNull });
  return { dir, home, baseEnv };
}

export function plainGit(dir, baseEnv, ...args) {
  return execFileSync('git', args, { cwd: dir, env: baseEnv, encoding: 'utf8' });
}

// a repo with one commit and sha-256 object names, or null when git cannot make one
export function sha256Repo() {
  const dir = makeDir('graveyard-sha256-');
  try {
    git(dir, 'init', '-q', '-b', 'main', '--object-format=sha256');
    writeFileSync(join(dir, 'a.txt'), 'a\n');
    git(dir, 'add', 'a.txt');
    git(dir, 'commit', '-q', '-m', 'first');
    return dir;
  } catch {
    return null;
  }
}
