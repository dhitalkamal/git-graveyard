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

export function findGitCalls() {
  return [];
}
