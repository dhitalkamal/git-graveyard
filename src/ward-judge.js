import path from 'node:path';
import { realpathSync } from 'node:fs';
import { findGitCalls } from './shell-split.js';
import { classify, guardedText } from './destructive.js';
import { isRevision, openWardRepo } from './ward-read.js';

const real = (p) => { try { return realpathSync(p); } catch { return p; } };

// input: a shell line or one word list. Returns [{ dir, env, text, worktree }], one per work tree
export async function judge(input, cwd, { env = process.env, signal } = {}) {
  const targets = new Map();
  for (const { cwd: base, words, call } of findGitCalls(input, cwd)) {
    if (!call.sub) continue;
    const verdict = classify(call);
    if (verdict.answer === 'no') continue;
    const dir = call.dirs.reduce((d, c) => path.resolve(d, c), base);
    const own = {};
    if (call.gitDir) own.GIT_DIR = path.resolve(dir, call.gitDir);
    if (call.workTree) own.GIT_WORK_TREE = path.resolve(dir, call.workTree);
    const callEnv = { ...env, ...own };
    if (verdict.answer === 'maybe' && await isRevision(verdict.word, { cwd: dir, env: callEnv, signal })) continue;
    const repo = await openWardRepo(dir, { env: callEnv, signal });
    const key = `${real(repo.top)}\0${real(repo.gitDir)}`;
    if (!targets.has(key)) targets.set(key, { dir, env: own, text: guardedText(words), worktree: null });
  }
  return [...targets.values()];
}
