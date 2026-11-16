#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, readPayload } from './payload.js';
import { scopeOf } from './scope.js';

const SPEC_FAIL = /^\s*\u2716\s+(.+?)(?:\s+\(\d[\d.]*m?s\))?\s*$/;
const TAP_FAIL = /^\s*not ok \d+ - (.+?)\s*$/;
const ERROR_LINE = /^\s*(\w*Error\b.*)$/;

export function firstFailure(output) {
  const rows = output.split(/\r?\n/);
  for (const row of rows) {
    const m = row.match(SPEC_FAIL) ?? row.match(TAP_FAIL);
    if (m) return m[1];
  }
  for (const row of rows) {
    const m = row.match(ERROR_LINE);
    if (m) return m[1].slice(0, 120);
  }
  return 'npm test exited with an error';
}

export function blockReason(name) {
  return `tests fail: ${name}. fix it before ending the turn`;
}

function cleanEnv() {
  const env = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

export function projectRoot() {
  return process.env.GRAVEYARD_ROOT
    ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
}

const payload = isMain(import.meta.url) ? readPayload() : null;
if (payload && scopeOf(payload)) {
  const r = spawnSync('npm', ['test'], {
    cwd: projectRoot(),
    encoding: 'utf8',
    env: cleanEnv(),
  });
  if (r.status !== 0) {
    const reason = blockReason(firstFailure(`${r.stdout}\n${r.stderr}`));
    process.stdout.write(`${JSON.stringify({ decision: 'block', reason })}\n`);
  }
}
