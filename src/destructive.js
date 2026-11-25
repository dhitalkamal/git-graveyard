import { hasLong, parseFlags } from './git-options.js';

const YES = { answer: 'yes' };
const NO = { answer: 'no' };

// call: { sub, args } from git-call.js. Returns { answer, word?, worktreePath? }
export function classify(call) {
  const rule = RULES[call.sub];
  return rule ? rule(parseFlags(call.sub, call.args), call.args) : NO;
}

const RULES = {};

RULES.reset = (f) => (['hard', 'merge', 'keep'].some((n) => hasLong(f, n)) ? YES : NO);
