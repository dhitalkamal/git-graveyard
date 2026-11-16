#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readPayload, toolKind, pathOf, isMain } from './payload.js';
import { scopeOf } from './scope.js';

const checker = fileURLToPath(new URL('../check-style.js', import.meta.url));

if (isMain(import.meta.url)) {
  const payload = readPayload();
  const scope = payload ? scopeOf(payload) : null;
  if (scope && toolKind(payload) === 'write' && pathOf(payload)) {
    const file = path.resolve(scope.cwd, pathOf(payload));
    if (existsSync(file)) {
      const r = spawnSync(process.execPath, [checker, file], { encoding: 'utf8' });
      process.stdout.write(r.stdout ?? '');
      process.stderr.write(r.stderr ?? '');
      process.exit(r.status === 1 ? 1 : 0);
    }
  }
}
