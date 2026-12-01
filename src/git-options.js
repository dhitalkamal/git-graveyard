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

const VALUE_LONG = {
  checkout: ['conflict', 'pathspec-from-file', 'orphan', 'unified', 'inter-hunk-context'],
  clean: ['exclude'],
  switch: ['conflict', 'orphan', 'create', 'force-create', 'unified', 'inter-hunk-context'],
  restore: ['source', 'conflict', 'pathspec-from-file', 'unified', 'inter-hunk-context'],
  branch: ['set-upstream-to', 'contains', 'no-contains', 'merged', 'no-merged', 'sort', 'format', 'points-at'],
  rm: ['pathspec-from-file'],
  reset: ['pathspec-from-file', 'unified', 'inter-hunk-context'],
};

const takesValue = (list, name) => name.length > 0 && (list.includes(name) || list.filter((n) => n.startsWith(name)).length === 1);

// longs: names before "--"; shorts: letters; words: non-option words, minus option values
export function parseFlags(sub, args) {
  const f = { longs: [], shorts: new Set(), words: [], dashdash: false, after: [] };
  const valueLong = VALUE_LONG[sub] ?? [];
  const valueShort = VALUE_SHORT[sub] ?? '';
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') {
      f.dashdash = true;
      f.after = args.slice(i + 1);
      break;
    }
    if (a.startsWith('--')) {
      const name = longName(a) ?? '';
      f.longs.push(name);
      if (!a.includes('=') && takesValue(valueLong, name)) i++;
    } else if (a.startsWith('-') && a.length > 1) {
      for (const l of scanCluster(sub, a)) f.shorts.add(l);
      const at = [...a.slice(1)].findIndex((ch) => valueShort.includes(ch));
      if (at !== -1 && at === a.length - 2) i++;
    } else {
      f.words.push(a);
    }
  }
  return f;
}

export const hasLong = (f, name) => f.longs.some((x) => x.length > 0 && name.startsWith(x));
export const hasOverride = (sub, f, name) => f.longs.some((x) => matchesOverride(sub, `--${x}`, name));
