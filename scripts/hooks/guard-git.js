#!/usr/bin/env node
import path from 'node:path';
import { readPayload, toolKind, commandOf, pathOf, addedTextOf, cwdOf, isMain } from './payload.js';
import { scopeOf } from './scope.js';
import {
  evaluateCommand, gitignoreAddsKiro, shellWritesKiroIgnore, MSG_GITIGNORE,
} from './git-rules.js';

export function decide(payload, cwd = cwdOf(payload)) {
  const kind = toolKind(payload);
  if (kind === 'shell') {
    const command = commandOf(payload);
    if (shellWritesKiroIgnore(command)) return MSG_GITIGNORE;
    return evaluateCommand(command, { cwd });
  }
  if (kind === 'write' && path.basename(pathOf(payload)) === '.gitignore') {
    return gitignoreAddsKiro(addedTextOf(payload)) ? MSG_GITIGNORE : null;
  }
  return null;
}

if (isMain(import.meta.url)) {
  const payload = readPayload();
  const scope = payload ? scopeOf(payload) : null;
  const reason = scope ? decide(payload, scope.cwd) : null;
  if (reason) {
    process.stderr.write(`${reason}\n`);
    process.exit(2);
  }
}
