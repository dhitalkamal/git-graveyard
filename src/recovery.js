import { join } from 'node:path';
import { git } from './git.js';

const read = (repo, args, opts = {}) => git(args, { cwd: repo.top ?? repo.dir, baseEnv: repo.baseEnv, ...opts });

async function headOf(repo) {
  try {
    return (await read(repo, ['rev-parse', '--verify', '-q', 'HEAD'])).trim();
  } catch {
    return null;
  }
}

// HEAD tree plus one file; the real index and the work tree are never used
export async function ghostCommit({ repo, w, tempDir, plan }) {
  const indexFile = join(tempDir, 'index');
  const head = await headOf(repo);
  if (head) await w.run(['read-tree', head], { indexFile });
  await w.run(['update-index', '-z', '--index-info'], { indexFile, input: `100644 ${plan.blob}\t${plan.path}\0` });
  const tree = (await w.run(['write-tree'], { indexFile })).trim();
  const parents = head ? ['-p', head] : [];
  const commit = (await w.run(['commit-tree', tree, ...parents], { input: plan.message })).trim();
  return { commit, path: plan.path };
}
