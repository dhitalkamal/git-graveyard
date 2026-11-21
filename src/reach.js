import { git } from './git.js';

// keep only the shas whose objects still exist
export async function existing(check, shas) {
  const found = await Promise.all(shas.map((s) => check.get(s)));
  return shas.filter((_, i) => found[i] && found[i].type === 'commit');
}

export function parseRevListParents(out) {
  const nodes = new Map();
  for (const line of out.split('\n')) {
    if (!line) continue;
    const [sha, ...parents] = line.split(' ');
    nodes.set(sha, parents);
  }
  return nodes;
}

// commits reachable from the candidates but from no live ref, with parents
export async function lostSet(repo, candidates, liveShas) {
  if (!candidates.length) return new Map();
  const input = [...candidates, ...[...liveShas].map((s) => `^${s}`)].join('\n') + '\n';
  const out = await git(['rev-list', '--stdin', '--parents'], {
    cwd: repo.dir, baseEnv: repo.baseEnv, input,
  });
  return parseRevListParents(out);
}
