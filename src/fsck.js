import { git } from './git.js';

const LINE = /^unreachable (commit|tree|blob|tag) ([0-9a-f]{40,64})$/;

export function parseFsck(out) {
  const found = { commit: [], tree: [], blob: [], tag: [] };
  for (const line of out.split('\n')) {
    const m = line.trim().match(LINE);
    if (m) found[m[1]].push(m[2]);
  }
  return found;
}

export async function listUnreachable(repo) {
  const out = await git(
    ['fsck', '--unreachable', '--no-reflogs', '--connectivity-only', '--no-progress'],
    { cwd: repo.dir, baseEnv: repo.baseEnv },
  );
  return parseFsck(out);
}
