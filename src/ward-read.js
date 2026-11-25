import { failureOf } from './git.js';
import { execGit, wardEnv } from './ward-exec.js';
import { GitRefused } from './ward-errors.js';

const IDENTS = new Set(['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT']);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function allowed(args) {
  switch (args[0]) {
    case 'rev-parse': case 'for-each-ref': case 'diff-tree': return true;
    case 'symbolic-ref': return same(args, ['symbolic-ref', '-q', 'HEAD']);
    case 'worktree': return same(args, ['worktree', 'list', '--porcelain']);
    case 'var': return args.length === 2 && IDENTS.has(args[1]);
    default: return false;
  }
}

// read-only git for the ward; resolves with stdout, rejects with the git error
export async function runRead(args, { cwd, env = process.env, signal } = {}) {
  if (!allowed(args)) throw new GitRefused(args, 'read runner');
  const r = await execGit(args, { cwd, env: wardEnv(env), signal });
  if (r.code !== 0) throw failureOf(args, r.code, r.stderr, cwd);
  return r.stdout;
}

import { BareRepo } from './ward-errors.js';

// { dir, top, gitDir, format }; throws NotARepo, GitMissing or BareRepo
export async function openWardRepo(dir, { env = process.env, signal } = {}) {
  const opts = { cwd: dir, env, signal };
  const bare = (await runRead(['rev-parse', '--is-bare-repository'], opts)).trim();
  if (bare === 'true') throw new BareRepo(dir);
  const out = await runRead(['rev-parse', '--path-format=absolute', '--git-dir', '--show-toplevel', '--show-object-format'], opts);
  const [gitDir, top, format] = out.trim().split('\n');
  return { dir, top, gitDir, format, bare: false };
}

// true when the word names a commit; an error, a timeout or a missing git means "not a revision"
export async function isRevision(word, { cwd, env = process.env, signal } = {}) {
  try {
    const out = await runRead(['rev-parse', '--verify', '--quiet', '--end-of-options', `${word}^{commit}`], { cwd, env, signal });
    return out.trim().length > 0;
  } catch {
    return false;
  }
}
