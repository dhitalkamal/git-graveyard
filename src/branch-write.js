import { candidates } from './branch-name.js';
import { git } from './git.js';

const zeroOf = (repo) => '0'.repeat(repo.format === 'sha256' ? 64 : 40);

async function refExists(repo, ref) {
  try {
    await git(['rev-parse', '--verify', '-q', ref], { cwd: repo.dir, baseEnv: repo.baseEnv });
    return true;
  } catch {
    return false;
  }
}

// creates one new branch; update-ref with an all-zero old value never overwrites
export async function createBranch({ repo, w, base, target, id }) {
  for (const name of candidates(base)) {
    const ref = `refs/heads/${name}`;
    try {
      await w.run(['update-ref', '-m', `graveyard: revive ${id}`, ref, target, zeroOf(repo)]);
      return name;
    } catch (e) {
      if (!(await refExists(repo, ref))) throw e;
    }
  }
  throw new Error(`no free branch name for ${base}`);
}
