import { statSync } from 'node:fs';
import { join } from 'node:path';
import { git, GitFailed } from './git.js';
import { parseTree } from './objects.js';
import { lineSet, buildIndex, bestMatch } from './seance.js';

export const MAX_GHOSTS = 200;
export const MAX_BYTES = 512 * 1024;

export function isBinary(buf) {
  return buf.subarray(0, 8000).includes(0);
}

export function looseMtime(objectsDir, sha) {
  try {
    return Math.floor(statSync(join(objectsDir, sha.slice(0, 2), sha.slice(2))).mtimeMs / 1000) * 1000;
  } catch {
    return null;
  }
}

// newest loose first, packed (no mtime) after them, at most max
export function pickNewest(blobs, mtimeOf, max = MAX_GHOSTS) {
  return blobs
    .map((sha) => ({ sha, mtime: mtimeOf(sha) }))
    .sort((a, b) => (b.mtime ?? -Infinity) - (a.mtime ?? -Infinity))
    .slice(0, max);
}

export function parseLsTree(out) {
  return out.split('\0').filter(Boolean).map((rec) => {
    const tab = rec.indexOf('\t');
    const [mode, type, sha, size] = rec.slice(0, tab).trim().split(/\s+/);
    return { mode, type, sha, size: Number(size), path: rec.slice(tab + 1) };
  });
}

async function readText(cat, sha) {
  const obj = await cat.get(sha);
  if (!obj || obj.size > MAX_BYTES || isBinary(obj.data)) return null;
  return obj.data.toString('utf8');
}

async function headFiles(repo, cat) {
  let out;
  try {
    out = await git(['ls-tree', '-r', '-z', '--long', 'HEAD'], { cwd: repo.dir, baseEnv: repo.baseEnv });
  } catch (e) {
    if (e instanceof GitFailed) return [];
    throw e;
  }
  const files = [];
  for (const f of parseLsTree(out)) {
    if (f.type !== 'blob' || !(f.size <= MAX_BYTES)) continue;
    const text = await readText(cat, f.sha);
    if (text !== null) files.push({ path: f.path, sha: f.sha, lines: lineSet(text) });
  }
  return files;
}

async function namedByTrees(cat, trees, hashBytes) {
  const named = new Set();
  for (const sha of trees) {
    const tree = await cat.get(sha);
    if (tree) for (const e of parseTree(tree.data, hashBytes)) named.add(e.sha);
  }
  return named;
}

export function ghostHeadline(guess) {
  return guess ? `Staged version of ${guess.path} (${guess.score} percent match)` : 'Staged file, owner unknown';
}

export async function findGhosts(repo, cat, unreachable) {
  const hashBytes = repo.format === 'sha256' ? 32 : 20;
  const named = await namedByTrees(cat, unreachable.tree, hashBytes);
  const blobs = unreachable.blob.filter((s) => !named.has(s));
  const picked = pickNewest(blobs, (s) => looseMtime(repo.objectsDir, s));
  const files = await headFiles(repo, cat);
  const index = buildIndex(files);
  const graves = [];
  for (const { sha, mtime } of picked) {
    const text = await readText(cat, sha);
    if (text === null) continue;
    const guess = bestMatch(lineSet(text), files, index);
    const head = guess ? files.find((f) => f.path === guess.path) : null;
    graves.push({
      kind: 'ghost-file', key: sha, headline: ghostHeadline(guess), origin: null,
      killer: 'never committed', diedAt: null, diedAtLabel: null,
      seenAt: mtime ? { label: 'staged at', at: mtime } : null,
      guess, commits: [], files: [],
      source: { pairs: [[head ? head.sha : null, sha, guess ? guess.path : 'unknown']] },
    });
  }
  return graves;
}
