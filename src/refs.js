import { git, GitFailed } from './git.js';

const WARD_PREFIX = 'refs/graveyard/ward/';

export function parseForEachRef(out) {
  return out.split('\x1e').map((r) => r.replace(/^\n/, '')).filter(Boolean).map((rec) => {
    const [sha, peeled, name] = rec.split('\x1f');
    return { name, sha, peeled: peeled || null };
  });
}

export function parseWorktreeHeads(out) {
  return out.split('\n').filter((l) => l.startsWith('HEAD ')).map((l) => l.slice(5).trim()).filter((sha) => !/^0+$/.test(sha));
}

async function headOf(repo) {
  try {
    const out = await git(['rev-parse', '--verify', '-q', 'HEAD'], { cwd: repo.dir, baseEnv: repo.baseEnv });
    return out.trim() || null;
  } catch (e) {
    if (e instanceof GitFailed) return null;
    throw e;
  }
}

export async function liveRefs(repo) {
  const opts = { cwd: repo.dir, baseEnv: repo.baseEnv };
  const [refsOut, head, wtOut] = await Promise.all([
    git(['for-each-ref', '--format=%(objectname)%1f%(*objectname)%1f%(refname)%1e'], opts),
    headOf(repo),
    git(['worktree', 'list', '--porcelain'], opts),
  ]);
  const refs = parseForEachRef(refsOut);
  const shas = new Set();
  for (const r of refs) {
    shas.add(r.sha);
    if (r.peeled) shas.add(r.peeled);
  }
  if (head) shas.add(head);
  for (const sha of parseWorktreeHeads(wtOut)) shas.add(sha);
  const branches = new Set(refs.filter((r) => r.name.startsWith('refs/heads/'))
    .map((r) => r.name.slice('refs/heads/'.length)));
  const wards = refs.filter((r) => r.name.startsWith(WARD_PREFIX)).map((r) => ({ name: r.name, sha: r.sha }));
  return { refs, shas, head, branches, wards };
}
