import { hasLong, hasOverride, parseFlags } from './git-options.js';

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
