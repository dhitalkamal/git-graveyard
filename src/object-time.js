import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { findInIndex, indexCount } from './pack-index.js';
import { readMtime } from './pack-mtimes.js';

const mtimeOf = (file) => Math.floor(statSync(file).mtimeMs / 1000) * 1000;

function listPacks(objectsDir) {
  const dir = join(objectsDir, 'pack');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.idx')).map((f) => {
    const base = f.slice(0, -4);
    return { idx: join(dir, f), pack: join(dir, `${base}.pack`), mtimes: join(dir, `${base}.mtimes`) };
  });
}

// returns a function: sha -> { start, clock, rough } or null when git holds no such object
export function openObjectClock(repo) {
  const hashBytes = repo.format === 'sha256' ? 32 : 20;
  const packs = listPacks(repo.objectsDir).map((p) => ({ ...p, buf: null }));
  const packTime = (p) => ({ start: mtimeOf(p.pack), clock: 'pack', rough: true });
  return (sha) => {
    try {
      return { start: mtimeOf(join(repo.objectsDir, sha.slice(0, 2), sha.slice(2))), clock: 'object', rough: false };
    } catch { /* not loose */ }
    for (const p of packs) {
      p.buf ??= readFileSync(p.idx);
      const at = findInIndex(p.buf, sha, hashBytes);
      if (at === -1) continue;
      if (!existsSync(p.mtimes)) return packTime(p);
      try {
        return { start: readMtime(readFileSync(p.mtimes), at, indexCount(p.buf)), clock: 'cruft', rough: false };
      } catch {
        return packTime(p);
      }
    }
    if (!packs.length) return null;
    return { ...packTime(packs.reduce((a, b) => (mtimeOf(a.pack) <= mtimeOf(b.pack) ? a : b))) };
  };
}
