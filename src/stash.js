const STASH = /^(?:WIP on|On) (.+?): /;
const INDEX = /^index on /;

// the branch a stash was made on, '' for a detached HEAD, or null when the
// commit does not have the stash shape
export function stashBranch(commit, subjectOf) {
  const m = commit.subject.match(STASH);
  const n = commit.parents.length;
  if (!m || (n !== 2 && n !== 3)) return null;
  if (!INDEX.test(subjectOf(commit.parents[1]))) return null;
  return m[1] === '(no branch)' ? '' : m[1];
}

// unreachable: Map sha -> parsed commit. inReflog: shas any reflog names.
// returns stash graves and the set of stash parents to keep out of other graves
export function stashGraves(unreachable, inReflog, summary) {
  const subjectOf = (sha) => unreachable.get(sha)?.subject ?? '';
  const graves = [];
  const parents = new Set();
  for (const [sha, c] of unreachable) {
    const branch = stashBranch(c, subjectOf);
    if (branch === null) continue;
    parents.add(c.parents[1]);
    if (c.parents[2]) parents.add(c.parents[2]);
    if (inReflog.has(sha)) continue;
    const pairs = [[c.parents[0], sha, 'tracked']];
    if (c.parents[2]) pairs.push([null, c.parents[2], 'untracked']);
    graves.push({
      kind: 'dropped-stash',
      key: sha,
      headline: `Uncommitted changes on ${branch || 'a detached HEAD'}`,
      origin: branch || null,
      killer: 'stash dropped',
      diedAt: null,
      diedAtLabel: null,
      seenAt: { label: 'stashed at', at: c.committer?.time ?? 0 },
      commits: [summary(sha, c)],
      source: { pairs },
      files: [],
    });
  }
  return { graves, parents };
}
