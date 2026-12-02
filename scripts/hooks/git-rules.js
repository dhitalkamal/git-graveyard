import { execFileSync } from 'node:child_process';
import path from 'node:path';

const PROTECTED = new Set(['main', 'develop']);
const SHELLS = new Set(['sh', 'bash', 'zsh']);
const VALUE_FLAGS = new Set(['--repo', '--receive-pack', '--exec', '--push-option']);
const SKIP_VALUE_GLOBALS = new Set(['-c', '--git-dir', '--work-tree', '--namespace']);

const MSG_FORCE =
  'blocked: force push is not allowed. Push normally to your feat/, fix/ or chore/ branch, or ask the user.';
const MSG_PROTECTED =
  'blocked: pushing to main or develop is not allowed. Push your feat/<slug>, fix/<slug> or chore/<slug> branch and ask the user to merge.';
const msgCommit = (branch) =>
  `blocked: git commit on ${branch} is not allowed. Run git switch -c feat/<slug> develop, then commit there.`;

export function splitCommands(input) {
  const cmds = [];
  let toks = [];
  let cur = '';
  let has = false;
  let quote = null;
  const endTok = () => {
    if (has) toks.push(cur);
    cur = '';
    has = false;
  };
  const endCmd = () => {
    endTok();
    if (toks.length) cmds.push(toks);
    toks = [];
  };
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < input.length) cur += input[++i];
      else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (c === '\\' && i + 1 < input.length) {
      cur += input[++i];
      has = true;
    } else if (';\n&|()`'.includes(c)) {
      endCmd();
    } else if (c === ' ' || c === '\t') {
      endTok();
    } else {
      cur += c;
      has = true;
    }
  }
  endCmd();
  return cmds;
}

function gitCall(tokens) {
  let i = 0;
  while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) i++;
  while (['sudo', 'command', 'exec', 'env', 'nohup'].includes(tokens[i])) i++;
  if (path.basename(tokens[i] ?? '') !== 'git') return null;
  i++;
  let dir = null;
  while (i < tokens.length && tokens[i].startsWith('-')) {
    if (tokens[i] === '-C') {
      dir = tokens[i + 1] ?? null;
      i += 2;
    } else if (SKIP_VALUE_GLOBALS.has(tokens[i])) {
      i += 2;
    } else {
      i++;
    }
  }
  return { sub: tokens[i], args: tokens.slice(i + 1), dir };
}

function destinationOf(refspec, branch) {
  const dest = refspec.includes(':') ? refspec.slice(refspec.lastIndexOf(':') + 1) : refspec;
  const name = dest.replace(/^refs\/heads\//, '');
  return name === '' || name === 'HEAD' ? branch : name;
}

function checkPush(args, branch) {
  const positional = [];
  for (let j = 0; j < args.length; j++) {
    const a = args[j];
    if (a === '--') {
      positional.push(...args.slice(j + 1));
      break;
    }
    if (a.startsWith('--')) {
      if (/^--force(-with-lease|-if-includes)?(=|$)/.test(a)) return MSG_FORCE;
      if (a === '--all' || a === '--mirror') return MSG_PROTECTED;
      if (VALUE_FLAGS.has(a)) j++;
    } else if (a.length > 1 && a.startsWith('-')) {
      if (/^-[A-Za-z]*f/.test(a)) return MSG_FORCE;
      if (a === '-o') j++;
    } else {
      positional.push(a);
    }
  }
  const refspecs = positional.slice(1);
  if (refspecs.some((r) => r.startsWith('+'))) return MSG_FORCE;
  const dests = refspecs.length ? refspecs.map((r) => destinationOf(r, branch)) : [branch];
  return dests.some((d) => PROTECTED.has(d)) ? MSG_PROTECTED : null;
}

export function defaultBranchOf(dir) {
  try {
    return execFileSync('git', ['-C', dir, 'branch', '--show-current'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

export function evaluateCommand(command, ctx = {}) {
  const branchOf = ctx.branchOf ?? defaultBranchOf;
  let cwd = ctx.cwd ?? process.cwd();
  for (const tokens of splitCommands(command)) {
    if (tokens[0] === 'cd' && tokens[1]) {
      cwd = path.resolve(cwd, tokens[1]);
      continue;
    }
    const shellAt = tokens.findIndex((t) => SHELLS.has(path.basename(t)));
    if (shellAt !== -1 && /^-\w*c$/.test(tokens[shellAt + 1] ?? '') && tokens[shellAt + 2]) {
      const inner = evaluateCommand(tokens[shellAt + 2], { ...ctx, cwd });
      if (inner) return inner;
    }
    const call = gitCall(tokens);
    if (!call) continue;
    const dir = call.dir ? path.resolve(cwd, call.dir) : cwd;
    if (call.sub === 'push') {
      const msg = checkPush(call.args, branchOf(dir));
      if (msg) return msg;
    } else if (call.sub === 'commit') {
      const branch = branchOf(dir);
      if (PROTECTED.has(branch)) return msgCommit(branch);
    }
  }
  return null;
}

const KIRO_LINE = /^\/?\.kiro(\/(\*{1,2})?|\*{1,2})?$/;

export function gitignoreAddsKiro(text) {
  return text.split(/\r?\n/).some((line) => KIRO_LINE.test(line.trim()));
}

export const MSG_GITIGNORE =
  'blocked: .kiro must stay in the repo, the hackathon requires it. Remove the .kiro line from your .gitignore edit.';

export function shellWritesKiroIgnore(command) {
  return (
    command.includes('.kiro') &&
    /(>>?|\btee\b|\bsed\s+-i)[^|;&\n]*\.gitignore/.test(command)
  );
}
