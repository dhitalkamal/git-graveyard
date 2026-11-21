import { git } from './git.js';

export const REFLOG_FORMAT = '%H%x1f%gD%x1f%gs%x1e';

export function formatReflog(entries) {
  return entries
    .map((e) => `${e.sha}\x1f${e.ref}@{${Math.floor(e.time / 1000)}}\x1f${e.subject}\x1e`)
    .join('\n');
}

function parseSelector(selector) {
  const at = selector.lastIndexOf('@{');
  if (at === -1 || !selector.endsWith('}')) return null;
  const seconds = Number(selector.slice(at + 2, -1));
  if (!Number.isFinite(seconds)) return null;
  return { ref: selector.slice(0, at), time: seconds * 1000 };
}

export function parseReflog(out) {
  const entries = [];
  for (const raw of out.split('\x1e')) {
    const rec = raw.replace(/^\n/, '');
    if (!rec) continue;
    const [sha, selector, subject = ''] = rec.split('\x1f');
    const sel = parseSelector(selector ?? '');
    if (!sha || !sel) continue;
    entries.push({ sha, ref: sel.ref, time: sel.time, subject, order: entries.length });
  }
  return entries;
}

// git log -g --all merges reflogs by date; inside one ref the output order is
// newest first, so grouping keeps that order
export function groupByRef(entries) {
  const byRef = new Map();
  for (const e of entries) {
    if (!byRef.has(e.ref)) byRef.set(e.ref, []);
    byRef.get(e.ref).push(e);
  }
  for (const list of byRef.values()) {
    list.forEach((e, i) => {
      e.newer = list[i - 1] ?? null;
      e.older = list[i + 1] ?? null;
    });
  }
  return byRef;
}

export async function readReflog(repo) {
  const out = await git(
    ['log', '-g', '--all', '--date=unix', '--no-show-signature', `--format=${REFLOG_FORMAT}`],
    { cwd: repo.dir, baseEnv: repo.baseEnv },
  );
  const entries = parseReflog(out);
  return { entries, byRef: groupByRef(entries) };
}
