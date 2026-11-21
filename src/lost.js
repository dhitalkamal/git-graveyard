// nodes: Map of sha -> parent shas, holding only lost commits.
// first: shas that claim before the structural tips (deleted branches, newest
// killers). returns [{ tip, commits }], commits from the tip back to the oldest.
export function groupChains(nodes, first = []) {
  const hasChild = new Set();
  for (const parents of nodes.values()) for (const p of parents) if (nodes.has(p)) hasChild.add(p);
  const tips = [...nodes.keys()].filter((s) => !hasChild.has(s));
  const claimers = [...new Set([...first.filter((s) => nodes.has(s)), ...tips])];
  const claimed = new Set();
  const groups = [];
  for (const tip of claimers) {
    if (claimed.has(tip)) continue;
    const commits = [];
    const stack = [tip];
    while (stack.length) {
      const sha = stack.pop();
      if (claimed.has(sha) || !nodes.has(sha)) continue;
      claimed.add(sha);
      commits.push(sha);
      const parents = nodes.get(sha);
      for (let i = parents.length - 1; i >= 0; i--) stack.push(parents[i]);
    }
    groups.push({ tip, commits });
  }
  return groups;
}

// trees to diff for a chain: the first parent below its oldest commit, then the tip
export function chainSource(shas, parentsOf) {
  const inChain = new Set(shas);
  let base = null;
  for (let i = shas.length - 1; i >= 0; i--) {
    const first = parentsOf(shas[i])[0] ?? null;
    if (!first || !inChain.has(first)) {
      base = first;
      break;
    }
  }
  return { pairs: [[base, shas[0], 'tracked']] };
}

const CHECKOUT = /^checkout: moving from (.+) to (.+)$/;

function refRank(ref) {
  if (ref.startsWith('refs/heads/')) return 0;
  if (ref === 'HEAD') return 1;
  return 2;
}

// newest entry in each reflog that names the tip, best ref first
function sightings(tip, byRef) {
  const found = [];
  for (const [ref, list] of byRef) {
    const hit = list.find((x) => x.sha === tip);
    if (hit) found.push(hit);
  }
  return found.sort((a, b) => refRank(a.ref) - refRank(b.ref) || b.time - a.time);
}

function originFromHead(entry) {
  for (let x = entry; x; x = x.older) {
    const m = x.subject.match(CHECKOUT);
    if (m) return m[2];
  }
  return null;
}

export function originOf(entry) {
  if (entry.ref.startsWith('refs/heads/')) return entry.ref.slice('refs/heads/'.length);
  if (entry.ref.startsWith('refs/remotes/')) return entry.ref.slice('refs/remotes/'.length);
  if (entry.ref === 'HEAD') return originFromHead(entry);
  return null;
}

// killer, died-at and origin of a lost tip from the reflog that moved off it
export function describeLost(tip, byRef, subjectOf) {
  const seen = sightings(tip, byRef).find((x) => x.newer) ?? null;
  return {
    killer: seen ? seen.newer.subject : null,
    diedAt: seen ? seen.newer.time : null,
    origin: seen ? originOf(seen) : null,
    headline: subjectOf(tip),
    ref: seen ? seen.ref : null,
  };
}

// local: what the local reflog commits reach inside the lost set; the rest is
// only reachable from remote-tracking reflogs
export function splitLocal(nodes, localSeeds) {
  const local = new Set();
  const stack = localSeeds.filter((s) => nodes.has(s));
  while (stack.length) {
    const sha = stack.pop();
    if (local.has(sha)) continue;
    local.add(sha);
    for (const p of nodes.get(sha)) if (nodes.has(p)) stack.push(p);
  }
  const remote = new Set([...nodes.keys()].filter((s) => !local.has(s)));
  return { local, remote };
}

// unreachable commits that no reflog names or reaches: their reflog already
// expired, or a rebase or cherry-pick was cut short
export function danglingGraves(unreachable, exclude, summary) {
  const nodes = new Map();
  for (const [sha, c] of unreachable) if (!exclude.has(sha)) nodes.set(sha, c.parents);
  return groupChains(nodes).map(({ tip, commits }) => {
    const c = unreachable.get(tip);
    return {
      kind: 'lost-commits',
      key: tip,
      headline: c.subject,
      origin: null,
      killer: 'reflog already expired',
      diedAt: null,
      diedAtLabel: null,
      seenAt: { label: 'committed at', at: c.committer?.time ?? 0 },
      commits: commits.map((s) => summary(s, unreachable.get(s))),
      source: chainSource(commits, (s) => unreachable.get(s).parents),
      files: [],
    };
  });
}
