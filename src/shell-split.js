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

export function findGitCalls(input, cwd) {
  const lines = Array.isArray(input) ? [input] : splitCommands(input);
  const found = [];
  for (const raw of lines) {
    const tokens = stripRedirects(raw);
    if (path.basename(tokens[0] ?? '').toLowerCase() === 'git') {
      found.push({ cwd, words: tokens, call: parseCall(tokens.slice(1)) });
    }
  }
  return found;
}
