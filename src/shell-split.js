import path from 'node:path';
import { homedir } from 'node:os';
import { parseCall } from './git-call.js';

// same rules as splitCommands in scripts/hooks/git-rules.js; a test keeps them equal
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

const GIT_NAMES = new Set(['git', 'git.exe']);
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
const REDIRECT = /^\d*(>>?|<<?<?)/;

// an operator that stands alone takes the next word as its target
function stripRedirects(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const m = tokens[i].match(REDIRECT);
    if (!m) { out.push(tokens[i]); continue; }
    if (m[0] === tokens[i]) i++;
  }
  return out;
}

const WRAPPERS = new Set(['sudo', 'command', 'exec', 'env', 'nohup', 'time', '!']);
const OPTION_VALUE = { sudo: new Set(['-u', '-g', '-C', '-D', '-h', '-p', '-r', '-t', '-U', '-T']), env: new Set(['-u', '-C', '-S']) };

// index of the program word, after VAR=value words and wrappers
function programAt(tokens) {
  let i = 0;
  while (i < tokens.length) {
    if (ASSIGN.test(tokens[i])) { i++; continue; }
    const wrapper = tokens[i];
    if (!WRAPPERS.has(wrapper)) break;
    i++;
    const values = OPTION_VALUE[wrapper];
    while (values && i < tokens.length && (tokens[i].startsWith('-') || (wrapper === 'env' && ASSIGN.test(tokens[i])))) {
      i += values.has(tokens[i]) ? 2 : 1;
    }
  }
  return i;
}

const SHELLS = new Set(['sh', 'bash', 'zsh']);

// the directory after "cd <arg>"; a variable or "-" cannot be known, so the directory stays
function afterCd(dir, arg) {
  if (!arg || arg === '-' || arg.includes('$')) return dir;
  const home = homedir();
  const expanded = arg === '~' ? home : arg.startsWith('~/') ? path.join(home, arg.slice(2)) : arg;
  return path.resolve(dir, expanded);
}

export function findGitCalls(input, cwd, depth = 0) {
  const lines = Array.isArray(input) ? [input] : splitCommands(input);
  const found = [];
  let dir = cwd;
  for (const raw of lines) {
    const tokens = stripRedirects(raw);
    if (tokens[0] === 'cd' || tokens[0] === 'pushd') {
      dir = afterCd(dir, tokens[1]);
      continue;
    }
    const at = programAt(tokens);
    if (GIT_NAMES.has(path.basename(tokens[at] ?? '').toLowerCase())) {
      const words = tokens.slice(at);
      found.push({ cwd: dir, words, call: parseCall(words.slice(1)) });
    } else if (SHELLS.has(path.basename(tokens[at] ?? '')) && depth < 3) {
      const [flag, script] = [tokens[at + 1], tokens[at + 2]];
      if (/^-\w*c$/.test(flag ?? '') && script) found.push(...findGitCalls(script, dir, depth + 1));
    }
  }
  return found;
}
