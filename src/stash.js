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
