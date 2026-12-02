import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './repo.js';

const OPTIONAL_LOCKS = { env: { GIT_OPTIONAL_LOCKS: '0' } };

function walk(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    return e.isDirectory() ? walk(full, base) : [full.slice(base.length)];
  }).sort();
}

const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

// every file under .git with refs, HEAD, reflogs, index, config, status and work tree mtimes
export function snapshot(dir) {
  const gitDir = join(dir, '.git');
  const files = walk(gitDir);
  const logs = Object.fromEntries(files.filter((f) => f.startsWith('/logs/')).map((f) => [f, hashOf(join(gitDir, f))]));
  return {
    refs: git(dir, 'for-each-ref', '--format=%(refname) %(objectname)'),
    head: readFileSync(join(gitDir, 'HEAD'), 'utf8'),
    logs,
    index: hashOf(join(gitDir, 'index')),
    config: hashOf(join(gitDir, 'config')),
    status: git(dir, 'status', '--porcelain', '--ignored', OPTIONAL_LOCKS),
    files,
    worktree: walk(dir).filter((f) => !f.startsWith('/.git/')).map((f) => [f, statSync(join(dir, f)).mtimeMs]),
  };
}
