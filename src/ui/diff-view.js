const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const KIND = { ' ': 'same', '-': 'removed', '+': 'added' };

// unified diff text -> rows { kind, old, new, text }. kind: head, hunk, same, added, removed, note
export function parseUnified(text) {
  if (!text) return [];
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const rows = [];
  let inHunk = false;
  let o = 0;
  let n = 0;
  for (const line of lines) {
    const h = line.match(HUNK);
    if (h) {
      [o, n] = [Number(h[1]), Number(h[2])];
      inHunk = true;
      rows.push({ kind: 'hunk', old: null, new: null, text: line });
    } else if (line.startsWith('diff --git ') || !inHunk) {
      inHunk = false;
      rows.push({ kind: 'head', old: null, new: null, text: line });
    } else if (line.startsWith('\\')) {
      rows.push({ kind: 'note', old: null, new: null, text: line });
    } else {
      const kind = KIND[line[0]] ?? 'same';
      rows.push({ kind, old: kind === 'added' ? null : o, new: kind === 'removed' ? null : n, text: line.slice(1) });
      if (kind !== 'added') o += 1;
      if (kind !== 'removed') n += 1;
    }
  }
  return rows;
}
