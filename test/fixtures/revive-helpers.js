import assert from 'node:assert/strict';
import { revive } from '../../src/revive.js';
import { scan } from '../../src/scan.js';
import { buildDisasters } from './disasters.js';
import { snapshotState, compareState } from './protected-state.js';
import { git, removeDir } from './repo.js';

export const NOW = Date.UTC(2026, 10, 16, 12);

export const fake = (kind, key, headline) => ({ kind, key, id: `${kind === 'dropped-stash' ? 's' : 'c'}:${key.slice(0, 7)}`, headline, commits: [], files: [] });

export function countObjects(dir) {
  const v = Object.fromEntries(git(dir, 'count-objects', '-v').trim().split('\n').map((l) => l.split(': ')));
  return Number(v.count) + Number(v['in-pack']);
}

export function allObjects(dir) {
  const out = git(dir, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname) %(objecttype)').trim().split('\n');
  return new Map(out.map((l) => l.split(' ')));
}

export async function withDisasters(fn) {
  const fx = buildDisasters({ now: NOW });
  try {
    const graves = await scan(fx.dir, { now: NOW, remotes: true, warn: () => {} });
    await fn(fx, graves);
  } finally { removeDir(fx.dir); }
}

export async function reviveChecked(fx, grave, opts = {}) {
  const before = snapshotState(fx.dir);
  const result = await revive(fx.dir, grave.id, { now: NOW, warn: () => {}, ...opts });
  const problems = compareState(before, snapshotState(fx.dir), { newRefs: [`refs/heads/${result.branch}`] });
  assert.deepEqual(problems, []);
  return result;
}
