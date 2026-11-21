import { candidates } from './branch-name.js';
import { git } from './git.js';
import { BranchBlocked, NoFreeName } from './revive-errors.js';

const zeroOf = (repo) => '0'.repeat(repo.format === 'sha256' ? 64 : 40);

async function refExists(repo, ref) {
  try {
    await git(['rev-parse', '--verify', '-q', ref], { cwd: repo.dir, baseEnv: repo.baseEnv });
    return true;
  } catch {
    return false;
  }
}

// the shortest prefix of the ref that already exists as a ref, else the ref itself
async function blockingRef(repo, ref) {
  const parts = ref.split('/');
  for (let n = 3; n < parts.length; n++) {
    const prefix = parts.slice(0, n).join('/');
    if (await refExists(repo, prefix)) return prefix;
  }
  return ref;
}

// creates one new branch; update-ref with an all-zero old value never overwrites
export async function createBranch({ repo, w, base, target, id, exists = (ref) => refExists(repo, ref) }) {
  for (const name of candidates(base)) {
    const ref = `refs/heads/${name}`;
    try {
      await w.run(['update-ref', '-m', `graveyard: revive ${id}`, ref, target, zeroOf(repo)]);
      return name;
    } catch (e) {
      if (await exists(ref)) continue;
      if (e.name === 'GitFailed') throw new BranchBlocked(name, await blockingRef(repo, ref));
      throw e;
    }
  }
  throw new NoFreeName(base);
}
