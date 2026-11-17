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
