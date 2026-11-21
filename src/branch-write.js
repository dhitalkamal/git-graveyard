import { candidates } from './branch-name.js';

const zeroOf = (repo) => '0'.repeat(repo.format === 'sha256' ? 64 : 40);

// creates one new branch; update-ref with an all-zero old value never overwrites
export async function createBranch({ repo, w, base, target, id }) {
  const name = candidates(base)[0];
  await w.run(['update-ref', '-m', `graveyard: revive ${id}`, `refs/heads/${name}`, target, zeroOf(repo)]);
  return name;
}
