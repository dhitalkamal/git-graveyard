import path from 'node:path';
import { realpathSync } from 'node:fs';
import { NotARepo } from './git.js';
import { BareRepo, NoDirectory } from './ward-errors.js';
import { findGitCalls } from './shell-split.js';
import { classify, guardedText } from './destructive.js';
import { isRevision, openWardRepo, runRead } from './ward-read.js';

// the linked work tree that "worktree remove <path>" names, else null
async function removedWorktree(word, dir, opts) {
  if (!word) return null;
  const listed = await runRead(['worktree', 'list', '--porcelain'], { cwd: dir, ...opts });
  const wanted = real(path.resolve(dir, word));
  const paths = listed.split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9));
  return paths.find((p) => real(p) === wanted) ?? null;
}

// nothing to save in a directory that is missing, not a repo or bare
const SKIPPED = [NotARepo, BareRepo, NoDirectory];

const real = (p) => { try { return realpathSync(p); } catch { return p; } };

// input: a shell line or one word list. Returns [{ dir, env, text, worktree }], one per work tree
export async function judge(input, cwd, { env = process.env, signal } = {}) {
  const targets = new Map();
  for (const { cwd: base, words, call } of findGitCalls(input, cwd)) {
    if (!call.sub) continue;
    const verdict = classify(call);
    if (verdict.answer === 'no') continue;
    let dir = call.dirs.reduce((d, c) => path.resolve(d, c), base);
    const own = {};
    if (call.gitDir) own.GIT_DIR = path.resolve(dir, call.gitDir);
    if (call.workTree) own.GIT_WORK_TREE = path.resolve(dir, call.workTree);
    const callEnv = { ...env, ...own };
    if (verdict.answer === 'maybe' && await isRevision(verdict.word, { cwd: dir, env: callEnv, signal })) continue;
    let repo;
    try {
      dir = (await removedWorktree(verdict.worktreePath, dir, { env: callEnv, signal })) ?? dir;
      repo = await openWardRepo(dir, { env: callEnv, signal });
    } catch (e) {
      if (SKIPPED.some((c) => e instanceof c)) continue;
      throw e;
    }
    const key = `${real(repo.top)}\0${real(repo.gitDir)}`;
    if (!targets.has(key)) targets.set(key, { dir, env: own, text: guardedText(words), worktree: null });
  }
  return [...targets.values()];
}
