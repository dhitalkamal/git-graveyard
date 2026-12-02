import { openRepo } from './repo.js';
import { liveRefs } from './refs.js';
import { readReflog } from './reflog.js';
import { openBatch } from './batch.js';
import { parseCommit } from './objects.js';
import { existing, lostSet } from './reach.js';
import { groupChains, describeLost, splitLocal, danglingGraves, chainSource } from './lost.js';
import { findDeletedBranches } from './branches.js';
import { listUnreachable } from './fsck.js';
import { stashGraves, stashBranch } from './stash.js';
import { fillChanges } from './changes.js';
import { assignIds } from './ids.js';
import { openObjectClock } from './object-time.js';
import { readGc, applyTimeLeft } from './time-left.js';
import { findGhosts } from './ghosts.js';
import { wardGraves } from './wards.js';
import { markRaised, readTips } from './raised.js';

async function readCommits(cat, shas) {
  const objs = await Promise.all(shas.map((s) => cat.get(s)));
  const map = new Map();
  shas.forEach((s, i) => { if (objs[i]) map.set(s, parseCommit(objs[i].data)); });
  return map;
}

export function commitSummary(sha, c) {
  return { sha, subject: c.subject, author: c.author?.name ?? '', date: c.author?.time ?? 0 };
}

// drop remote-only commits unless asked for them
export function visibleLost(lost, entries, remotes) {
  const seeds = entries.filter((e) => !e.ref.startsWith('refs/remotes/')).map((e) => e.sha);
  const { remote } = splitLocal(lost, seeds);
  if (remotes || !remote.size) return lost;
  return new Map([...lost].filter(([sha]) => !remote.has(sha)));
}

function lostGraves(lost, byRef, commits, branches) {
  const subjectOf = (sha) => commits.get(sha)?.subject ?? '';
  const deleted = findDeletedBranches(byRef.get('HEAD') ?? [], branches).filter((b) => lost.has(b.tip));
  const deletedByTip = new Map(deleted.map((b) => [b.tip, b]));
  const tipsByKiller = [...lost.keys()]
    .map((sha) => ({ sha, d: describeLost(sha, byRef, subjectOf) }))
    .filter((t) => t.d.killer)
    .sort((a, b) => b.d.diedAt - a.d.diedAt)
    .map((t) => t.sha);
  return groupChains(lost, [...deletedByTip.keys(), ...tipsByKiller]).map(({ tip, commits: shas }) => {
    const summaries = shas.map((s) => commitSummary(s, commits.get(s)));
    const b = deletedByTip.get(tip);
    const source = chainSource(shas, (s) => commits.get(s).parents);
    if (b) {
      return {
        kind: 'deleted-branch', key: tip, headline: subjectOf(tip), origin: b.name,
        killer: b.killer, diedAt: b.lastSeen, diedAtLabel: 'last seen', commits: summaries, source, files: [],
      };
    }
    const d = describeLost(tip, byRef, subjectOf);
    return {
      kind: 'lost-commits',
      key: tip,
      headline: d.headline,
      origin: d.origin,
      killer: d.killer,
      diedAt: d.diedAt,
      diedAtLabel: null,
      commits: summaries,
      source,
      files: [],
    };
  });
}

const restrict = (nodes, keep) => new Map([...nodes].filter(([sha]) => keep.has(sha)));

export const timeOf = (g) => g.diedAt ?? g.seenAt?.at ?? 0;

export async function scan(dir, { now = Date.now(), ghosts = true, remotes = false, baseEnv, warn = (w) => process.stderr.write(`${w}\n`) } = {}) {
  const repo = await openRepo(dir, { baseEnv });
  const [live, log] = await Promise.all([liveRefs(repo), readReflog(repo)]);
  const check = openBatch(repo.dir, { check: true, baseEnv });
  const cat = openBatch(repo.dir, { baseEnv });
  try {
    const candidates = await existing(check, [...new Set(log.entries.map((e) => e.sha))]);
    const reflogReach = await lostSet(repo, candidates, live.shas);
    // refs/stash entries are stashes git stash list still shows, not lost work
    const seeds = log.entries.filter((e) => e.ref !== 'refs/stash').map((e) => e.sha);
    const lost = restrict(reflogReach, splitLocal(reflogReach, seeds).local);
    const commits = await readCommits(cat, [...lost.keys()]);
    const graves = lostGraves(visibleLost(lost, log.entries, remotes), log.byRef, commits, live.branches);
    const unreachable = await listUnreachable(repo);
    const loose = await readCommits(cat, unreachable.commit);
    const inReflog = new Set(log.entries.map((e) => e.sha));
    const stashes = stashGraves(loose, inReflog, commitSummary);
    graves.push(...stashes.graves);
    const exclude = new Set([...reflogReach.keys(), ...stashes.parents, ...stashes.graves.map((g) => g.key)]);
    for (const [sha, c] of loose) if (stashBranch(c, (s) => loose.get(s)?.subject ?? '') !== null) exclude.add(sha);
    graves.push(...danglingGraves(loose, exclude, commitSummary));
    if (ghosts) graves.push(...await findGhosts(repo, cat, unreachable));
    const wardCommits = await readCommits(cat, live.wards.map((w) => w.sha));
    graves.push(...wardGraves(live.wards, wardCommits, commitSummary));
    await fillChanges(repo, cat, graves);
    const gc = await readGc(repo, warn);
    applyTimeLeft(graves, { entries: log.entries, clockOf: openObjectClock(repo), now, ...gc });
    const tips = await readTips(repo);
    const full = markRaised(graves.map((g) => ({ diedAtLabel: null, seenAt: null, guess: null, ...g })), tips);
    full.sort((a, b) => timeOf(b) - timeOf(a));
    assignIds(full);
    return full;
  } finally {
    await Promise.all([check.close(), cat.close()]);
  }
}
