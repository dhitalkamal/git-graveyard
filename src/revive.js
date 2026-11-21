import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir as osTmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from './git.js';
import { openRepo } from './repo.js';
import { openWriter } from './gitw.js';
import { planRevive } from './revive-plan.js';
import { createBranch } from './branch-write.js';
import { scan as scanRepo } from './scan.js';
import { resolveGrave } from './ids.js';
import { UsageError } from './args.js';
import { BareRepo } from './revive-errors.js';

async function preflight(dir, baseEnv) {
  const out = await git(['rev-parse', '--is-bare-repository'], { cwd: dir, baseEnv });
  if (out.trim() === 'true') throw new BareRepo(dir);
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
  if (plan.type !== 'ref') throw new Error(`revive of ${grave.kind} is not built yet`);
  const repo = await openRepo(dir, { baseEnv });
  const tempDir = await mkdtemp(join(tmpdir, 'graveyard-revive-'));
  try {
    const w = openWriter({ repo, tempDir, baseEnv });
    const branch = await createBranch({ repo, w, base: plan.base, target: plan.target, id: plan.id });
    return { branch, id: plan.id, kind: plan.kind, target: plan.target, grave, plan };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
