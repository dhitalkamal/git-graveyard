#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readPayload, toolKind, pathOf, resolveFrom, isMain } from './payload.js';

const checker = fileURLToPath(new URL('../check-style.js', import.meta.url));

if (isMain(import.meta.url)) {
  const payload = readPayload();
  if (payload && toolKind(payload) === 'write' && pathOf(payload)) {
    const file = resolveFrom(payload, pathOf(payload));
    if (existsSync(file)) {
      const r = spawnSync(process.execPath, [checker, file], { encoding: 'utf8' });
      process.stdout.write(r.stdout ?? '');
      process.stderr.write(r.stderr ?? '');
      process.exit(r.status === 1 ? 1 : 0);
    }
  }
}
