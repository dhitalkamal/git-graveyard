// the long name of a token like --har or --hard=1, or null
function longName(token) {
  if (typeof token !== 'string' || !token.startsWith('--') || token.length < 3) return null;
  const eq = token.indexOf('=');
  return token.slice(2, eq === -1 ? undefined : eq);
}

// a destructive option matches by any prefix; a prefix git calls ambiguous costs one extra snapshot
export function matchesLong(token, name) {
  const x = longName(token);
  return x !== null && x.length > 0 && name.startsWith(x);
}

// long options of the subcommands that have an override; a test checks them against git <sub> -h
export const LONG = {
  clean: ['force', 'dry-run', 'interactive', 'exclude', 'quiet', 'no-quiet'],
  rm: ['cached', 'force', 'dry-run', 'quiet', 'ignore-unmatch', 'sparse', 'pathspec-from-file', 'pathspec-file-nul'],
  restore: [
    'source', 'patch', 'worktree', 'staged', 'quiet', 'progress', 'no-progress', 'ours', 'theirs', 'merge', 'conflict',
    'ignore-unmerged', 'ignore-skip-worktree-bits', 'recurse-submodules', 'no-recurse-submodules', 'overlay',
    'no-overlay', 'pathspec-from-file', 'pathspec-file-nul', 'unified', 'inter-hunk-context',
  ],
};

// an override can only remove a snapshot, so it matches an exact name or a prefix no other option shares
export function matchesOverride(sub, token, name) {
  const x = longName(token);
  if (!x || !name.startsWith(x)) return false;
  const all = LONG[sub] ?? [name];
  return x === name || all.filter((n) => n.startsWith(x)).length === 1;
}

// short letters that take a value; the rest of a cluster after one is that value
export const VALUE_SHORT = { clean: 'e', switch: 'cC', checkout: 'bB', restore: 's', branch: 'u', stash: 'm' };

export function scanCluster(sub, token) {
  const letters = new Set();
  if (typeof token !== 'string' || token.startsWith('--') || token.length < 2 || token[0] !== '-') return letters;
  for (const ch of token.slice(1)) {
    letters.add(ch);
    if ((VALUE_SHORT[sub] ?? '').includes(ch)) break;
  }
  return letters;
}
