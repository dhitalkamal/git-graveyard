import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir as osTmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from './git.js';
import { openRepo } from './repo.js';
import { openWriter } from './gitw.js';
import { planRevive } from './revive-plan.js';
import { ghostCommit, stashCommit } from './recovery.js';
import { createBranch } from './branch-write.js';
import { scan as scanRepo } from './scan.js';
import { resolveGrave } from './ids.js';
import { UsageError } from './args.js';
import { BareRepo, Pruned } from './revive-errors.js';

async function preflight(dir, baseEnv) {
  const out = await git(['rev-parse', '--is-bare-repository'], { cwd: dir, baseEnv });
  if (out.trim() === 'true') throw new BareRepo(dir);
}

// the objects a plan names must still exist, or nothing is created
async function checkObjects(repo, plan) {
  const shas = [plan.target, plan.source, plan.blob].filter(Boolean);
  for (const sha of shas) {
    try {
      await git(['cat-file', '-e', sha], { cwd: repo.top ?? repo.dir, baseEnv: repo.baseEnv });
    } catch (e) {
      if (e.name === 'GitFailed') throw new Pruned(plan.id, sha);
      throw e;
    }
  }
}

// commit-tree never signs; say so when the user's config asked for signing
async function signingWasOn(repo) {
  try {
    const out = await git(['config', '--get', '--type=bool', 'commit.gpgsign'], { cwd: repo.top ?? repo.dir, baseEnv: repo.baseEnv });
    return out.trim() === 'true';
  } catch {
    return false;
  }
}

async function headExists(repo) {
  try {
    await git(['rev-parse', '--verify', '-q', 'HEAD'], { cwd: repo.top ?? repo.dir, baseEnv: repo.baseEnv });
    return true;
  } catch {
    return false;
  }
}

// the first parent of the oldest commit, for the cherry-pick range; null for a root commit
async function rangeBase(repo, grave) {
  const oldest = grave.commits.at(-1)?.sha;
  if (!oldest || grave.commits.length < 2) return null;
  const text = await git(['cat-file', 'commit', oldest], { cwd: repo.top ?? repo.dir, baseEnv: repo.baseEnv });
  return text.split('\n\n')[0].split('\n').find((l) => l.startsWith('parent '))?.slice(7) ?? null;
}

async function findGrave(dir, id, { scan, baseEnv, warn, now }) {
  const graves = await scan(dir, { now, baseEnv, remotes: true, ghosts: true, ...(warn ? { warn } : {}) });
  const found = resolveGrave(graves, id);
  if (found.grave) return found.grave;
  if (found.reason === 'ambiguous') {
    const rows = found.matches.map((m) => graves.find((g) => g.id === m)).map((g) => `  ${g.id} ${g.kind} ${g.headline}`);
    throw new UsageError(`${id} matches ${rows.length} graves:\n${rows.join('\n')}\nUse more characters.`);
  }
  throw new UsageError(`no grave matches ${id}. Run graveyard scan to list graves.`);
}

export async function revive(dir, id, { baseEnv, warn, now = Date.now(), scan = scanRepo, tmpdir = osTmpdir() } = {}) {
  await preflight(dir, baseEnv);
  const grave = await findGrave(dir, id, { scan, baseEnv, warn, now });
  const plan = planRevive(grave);
  const repo = await openRepo(dir, { baseEnv });
  await checkObjects(repo, plan);
  const tempDir = await mkdtemp(join(tmpdir, 'graveyard-revive-'));
  try {
    const w = openWriter({ repo, tempDir, baseEnv });
    let target = plan.target;
    let skipped = 0;
    let path = null;
    if (plan.type === 'stash') ({ commit: target, skipped } = await stashCommit({ repo, w, tempDir, plan }));
    if (plan.type === 'ghost') ({ commit: target, path } = await ghostCommit({ repo, w, tempDir, plan }));
    const branch = await createBranch({ repo, w, base: plan.base, target, id: plan.id });
    return { branch, id: plan.id, kind: plan.kind, target, skipped, path, commitCount: Math.max(grave.commits.length, 1), base: await rangeBase(repo, grave), unborn: !(await headExists(repo)), unsigned: plan.builds && await signingWasOn(repo), grave, plan };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
