import { git } from './git.js';
import { BareRepo } from './revive-errors.js';

async function preflight(dir, baseEnv) {
  const out = await git(['rev-parse', '--is-bare-repository'], { cwd: dir, baseEnv });
  if (out.trim() === 'true') throw new BareRepo(dir);
}

export async function revive(dir, id, { baseEnv } = {}) {
  await preflight(dir, baseEnv);
  throw new Error(`revive of ${id} is not built yet`);
}
