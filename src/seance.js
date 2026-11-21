export const THRESHOLD = 0.4;

export function lineSet(text) {
  const set = new Set();
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (line) set.add(line);
  }
  return set;
}

function ratio(shared, a, b) {
  const union = a + b - shared;
  return union === 0 ? 0 : shared / union;
}

export function jaccard(a, b) {
  let shared = 0;
  for (const line of a) if (b.has(line)) shared += 1;
  return ratio(shared, a.size, b.size);
}

// files: [{ path, lines }]. one pass over a map from line to file ids, so each
// ghost costs its own lines, not files times lines
export function buildIndex(files) {
  const index = new Map();
  files.forEach((f, id) => {
    for (const line of f.lines) {
      if (!index.has(line)) index.set(line, []);
      index.get(line).push(id);
    }
  });
  return index;
}

export function scoreAll(ghost, files, index = buildIndex(files)) {
  const shared = new Array(files.length).fill(0);
  for (const line of ghost) for (const id of index.get(line) ?? []) shared[id] += 1;
  return files.map((f, id) => ratio(shared[id], ghost.size, f.lines.size));
}

export function bestMatch(ghost, files, index = buildIndex(files)) {
  const scores = scoreAll(ghost, files, index);
  let best = -1;
  scores.forEach((s, i) => { if (best === -1 || s > scores[best]) best = i; });
  if (best === -1 || scores[best] < THRESHOLD) return null;
  return { path: files[best].path, score: Math.round(scores[best] * 100) };
}
