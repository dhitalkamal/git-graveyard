import { git } from './git.js';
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

export async function revive(dir, id, { baseEnv, warn, now = Date.now(), scan = scanRepo } = {}) {
  await preflight(dir, baseEnv);
  const grave = await findGrave(dir, id, { scan, baseEnv, warn, now });
  throw new Error(`revive of ${grave.id} is not built yet`);
}
