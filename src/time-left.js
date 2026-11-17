import { git, GitFailed } from './git.js';
import { expiryFor, timeLeft, stateOf } from './gc-time.js';

async function configValue(repo, name) {
  try {
    return (await git(['config', '--get', name], { cwd: repo.dir, baseEnv: repo.baseEnv })).trim();
  } catch (e) {
    if (e instanceof GitFailed) return undefined;
    throw e;
  }
}

export async function readGc(repo, warn) {
  const names = ['gc.reflogExpireUnreachable', 'gc.pruneExpire'];
  const [reflog, prune] = await Promise.all(names.map(async (n) => expiryFor(n, await configValue(repo, n), warn)));
  return { reflogLen: reflog, pruneLen: prune };
}

const REFLOG_KINDS = new Set(['lost-commits', 'deleted-branch']);

// sets timeLeft and state on every grave except wards, which never expire
export function applyTimeLeft(graves, { entries, clockOf, reflogLen, pruneLen, now }) {
  const newest = new Map();
  for (const e of entries) if (!(newest.get(e.sha) >= e.time)) newest.set(e.sha, e.time);
  for (const g of graves) {
    if (g.kind === 'ward-snapshot') continue;
    if (REFLOG_KINDS.has(g.kind) && !g.seenAt) {
      const start = Math.max(0, ...g.commits.map((c) => newest.get(c.sha) ?? 0));
      g.timeLeft = timeLeft({ start, length: reflogLen, now, clock: 'reflog' });
    } else {
      const c = clockOf(g.key) ?? { start: now, clock: 'object', rough: true };
      g.timeLeft = timeLeft({ start: c.start, length: pruneLen, now, clock: c.clock, rough: c.rough });
    }
    g.state = stateOf(g.timeLeft.ms);
  }
}
