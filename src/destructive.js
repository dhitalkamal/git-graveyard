import { hasLong, hasOverride, matchesLong, parseFlags } from './git-options.js';

const YES = { answer: 'yes' };
const NO = { answer: 'no' };

// call: { sub, args } from git-call.js. Returns { answer, word?, worktreePath? }
export function classify(call) {
  const rule = RULES[call.sub];
  return rule ? rule(parseFlags(call.sub, call.args), call.args) : NO;
}

const RULES = {};

RULES.reset = (f) => (['hard', 'merge', 'keep'].some((n) => hasLong(f, n)) ? YES : NO);

RULES.clean = (f) => {
  const force = f.shorts.has('f') || hasLong(f, 'force');
  const dry = f.shorts.has('n') || hasOverride('clean', f, 'dry-run');
  return force && !dry ? YES : NO;
};

RULES.checkout = (f) => {
  if (f.dashdash || f.words.includes('.')) return YES;
  if (f.shorts.has('f') || hasLong(f, 'force') || hasLong(f, 'pathspec-from-file')) return YES;
  if (f.shorts.has('b') || f.shorts.has('B') || hasLong(f, 'orphan')) return NO;
  if (f.words.length >= 2) return YES;
  return f.words.length === 1 ? { answer: 'maybe', word: f.words[0] } : NO;
};

RULES.switch = (f) => (f.shorts.has('f') || hasLong(f, 'force') || hasLong(f, 'discard-changes') ? YES : NO);

RULES.restore = (f) => {
  const staged = f.shorts.has('S') || hasOverride('restore', f, 'staged');
  const worktree = f.shorts.has('W') || hasOverride('restore', f, 'worktree');
  return staged && !worktree ? NO : YES;
};

RULES.stash = (f) => (['drop', 'clear'].includes(f.words[0]) ? YES : NO);

RULES.branch = (f) => {
  if (f.shorts.has('D')) return YES;
  const del = f.shorts.has('d') || hasLong(f, 'delete');
  return del && (f.shorts.has('f') || hasLong(f, 'force')) ? YES : NO;
};

RULES.worktree = (f) => {
  if (f.words[0] !== 'remove' || !(f.shorts.has('f') || hasLong(f, 'force'))) return NO;
  return { answer: 'yes', worktreePath: f.words[1] ?? null };
};

RULES.reflog = (f) => (['expire', 'delete'].includes(f.words[0]) ? YES : NO);

RULES.gc = (f, args) => {
  const end = args.indexOf('--');
  const before = end === -1 ? args : args.slice(0, end);
  const hit = before.some((a) => matchesLong(a, 'prune') && a.slice(a.indexOf('=') + 1) !== 'never');
  return hit ? YES : NO;
};

RULES['filter-branch'] = () => YES;
RULES['filter-repo'] = () => YES;

RULES.rm = (f) => {
  const force = f.shorts.has('f') || hasLong(f, 'force');
  const off = f.shorts.has('n') || hasOverride('rm', f, 'cached') || hasOverride('rm', f, 'dry-run');
  return force && !off ? YES : NO;
};

// the words of one git call as the ward message names it: base name git, quoted, one line, at most 200 characters
export function guardedText(words) {
  const quote = (w) => (/\s/.test(w) ? `'${w}'` : w);
  const text = ['git', ...words.slice(1)].map(quote).join(' ').replace(/[\x00-\x1f\x7f]/g, ' ');
  return [...text].slice(0, 200).join('');
}
