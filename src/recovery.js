import { join } from 'node:path';
import { git } from './git.js';
import { PathClash } from './revive-errors.js';

const read = (repo, args, opts = {}) => git(args, { cwd: repo.top ?? repo.dir, baseEnv: repo.baseEnv, ...opts });

async function headOf(repo) {
  try {
    return (await read(repo, ['rev-parse', '--verify', '-q', 'HEAD'])).trim();
  } catch {
    return null;
  }
}

async function entryAt(repo, head, path) {
  const env = { ...(repo.baseEnv ?? process.env), GIT_LITERAL_PATHSPECS: '1' };
  const out = await read(repo, ['ls-tree', '-z', head, '--', path], { baseEnv: env });
  const first = out.split('\0')[0];
  if (!first) return null;
  const [meta] = first.split('\t');
  const [, type, sha] = meta.split(' ');
  return { type, sha };
}

// update-index --index-info replaces a clashing entry without a word, so look first
async function checkPath(repo, head, plan) {
  const parts = plan.path.split('/');
  for (let n = 1; n <= parts.length; n++) {
    const entry = await entryAt(repo, head, parts.slice(0, n).join('/'));
    if (!entry) return;
    const full = n === parts.length;
    if (!full && entry.type !== 'tree') throw new PathClash(plan.id, plan.path);
    if (full && (entry.type !== 'blob' || entry.sha !== plan.blob)) throw new PathClash(plan.id, plan.path);
  }
}

// HEAD tree plus one file; the real index and the work tree are never used
export async function ghostCommit({ repo, w, tempDir, plan }) {
  const indexFile = join(tempDir, 'index');
  const head = await headOf(repo);
  if (head) {
    await checkPath(repo, head, plan);
    await w.run(['read-tree', head], { indexFile });
  }
  await w.run(['update-index', '-z', '--index-info'], { indexFile, input: `100644 ${plan.blob}\t${plan.path}\0` });
  const tree = (await w.run(['write-tree'], { indexFile })).trim();
  const parents = head ? ['-p', head] : [];
  const commit = (await w.run(['commit-tree', tree, ...parents], { input: plan.message })).trim();
  return { commit, path: plan.path };
}

// "<mode> <type> <sha>\t<path>" records, NUL separated
function parseTree(out) {
  return out.split('\0').filter(Boolean).map((rec) => {
    const [meta, path] = [rec.slice(0, rec.indexOf('\t')), rec.slice(rec.indexOf('\t') + 1)];
    const [mode, type, sha] = meta.split(' ');
    return { mode, type, sha, path };
  });
}

// git cannot hold both, and update-index would replace the tracked entry silently
export function splitUntracked(trackedPaths, entries) {
  const tracked = new Set(trackedPaths);
  const dirs = new Set(trackedPaths.flatMap((p) => p.split('/').slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join('/'))));
  const clashes = (path) => {
    if (tracked.has(path) || dirs.has(path)) return true;
    const parts = path.split('/');
    return parts.slice(0, -1).some((_, i) => tracked.has(parts.slice(0, i + 1).join('/')));
  };
  const keep = entries.filter((e) => !clashes(e.path));
  return { keep, skipped: entries.length - keep.length };
}

async function parentsOf(repo, sha) {
  const text = await read(repo, ['cat-file', 'commit', sha]);
  const header = text.split('\n\n')[0];
  return header.split('\n').filter((l) => l.startsWith('parent ')).map((l) => l.slice(7));
}

// the stash tree on top of the commit the stash was made from
export async function stashCommit({ repo, w, tempDir, plan }) {
  const indexFile = join(tempDir, 'index');
  const [base, , third] = await parentsOf(repo, plan.source);
  let skipped = 0;
  await w.run(['read-tree', plan.source], { indexFile });
  if (third) {
    const entries = parseTree(await read(repo, ['ls-tree', '-r', '-z', third]));
    const tracked = (await read(repo, ['ls-tree', '-r', '-z', '--name-only', plan.source])).split('\0').filter(Boolean);
    const split = splitUntracked(tracked, entries);
    skipped = split.skipped;
    const input = split.keep.map((e) => `${e.mode} ${e.sha}\t${e.path}\0`).join('');
    if (input) await w.run(['update-index', '-z', '--index-info'], { indexFile, input });
  }
  const tree = (await w.run(['write-tree'], { indexFile })).trim();
  const commit = (await w.run(['commit-tree', tree, '-p', base], { input: plan.message })).trim();
  return { commit, skipped };
}
